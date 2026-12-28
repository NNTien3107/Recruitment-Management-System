import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { StorageService } from '../common/storage';
import { normalizeUploadedFilename } from '../common/utils/file-response';
import { validateCvFile } from '../common/validators/file-signature.validator';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateCvDto } from './dto/update-cv.dto';
import { UploadCvDto } from './dto/upload-cv.dto';

export const cvSelect = {
  id: true,
  candidateId: true,
  name: true,
  originalName: true,
  mimeType: true,
  fileSize: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CvSelect;

@Injectable()
export class CvsService {
  private readonly logger = new Logger(CvsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  /**
   * Khóa dòng User của ứng viên trong transaction để tuần tự hóa các thao tác
   * tạo/cập nhật/xóa CV đồng thời, đảm bảo mỗi ứng viên luôn có tối đa 1 CV mặc định.
   */
  private async lockCandidateForCvMutation(
    tx: Prisma.TransactionClient,
    candidateId: string,
  ): Promise<void> {
    if (typeof tx.$queryRaw === 'function') {
      await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${candidateId} FOR UPDATE`;
    }
  }

  private resolveCvName(providedName: string | undefined, fallbackOriginalName: string): string {
    if (providedName !== undefined) {
      const trimmed = providedName.trim().normalize('NFC');
      if (!trimmed) {
        throw new BadRequestException('Tên CV không được để trống');
      }
      return trimmed;
    }

    const fallback = fallbackOriginalName.trim().normalize('NFC');
    return fallback || `CV ${new Date().toLocaleDateString('vi-VN')}`;
  }

  async upload(
    candidateId: string,
    file?: { buffer?: Buffer; originalname?: string; size?: number; mimetype?: string },
    dto?: UploadCvDto,
  ) {
    if (!candidateId) {
      throw new BadRequestException('ID ứng viên không hợp lệ');
    }

    const validated = validateCvFile(file);
    const normalizedOriginalName = normalizeUploadedFilename(
      file!.originalname,
      validated.extension,
    );
    const cvName = this.resolveCvName(dto?.name, normalizedOriginalName);

    const uploadResult = await this.storageService.upload(
      {
        buffer: file!.buffer!,
        originalname: normalizedOriginalName,
        mimetype: validated.mimeType,
        size: file!.buffer!.length,
      },
      { folder: 'cvs', extension: validated.extension },
    );

    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.lockCandidateForCvMutation(tx, candidateId);

        const existingDefaultCv = await tx.cv.findFirst({
          where: { candidateId, isDefault: true },
          select: { id: true },
        });

        const shouldBeDefault = dto?.isDefault === true || !existingDefaultCv;

        if (shouldBeDefault) {
          await tx.cv.updateMany({
            where: { candidateId, isDefault: true },
            data: { isDefault: false },
          });
        }

        return tx.cv.create({
          data: {
            candidateId,
            name: cvName,
            fileKey: uploadResult.key,
            originalName: normalizedOriginalName,
            mimeType: validated.mimeType,
            fileSize: uploadResult.size,
            isDefault: shouldBeDefault,
          },
          select: cvSelect,
        });
      });
    } catch (error) {
      await this.storageService.delete(uploadResult.key).catch(() => undefined);
      throw error;
    }
  }

  async findAll(candidateId: string) {
    return this.prisma.cv.findMany({
      where: { candidateId },
      select: cvSelect,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async findOne(id: string, candidateId: string) {
    const cv = await this.prisma.cv.findUnique({
      where: { id },
      select: cvSelect,
    });

    if (!cv) {
      throw new NotFoundException('Không tìm thấy thông tin CV');
    }

    if (cv.candidateId !== candidateId) {
      throw new ForbiddenException('Bạn không có quyền truy cập CV này');
    }

    return cv;
  }

  async getDownloadStream(id: string, requester: { id: string; role?: string }) {
    const cv = await this.prisma.cv.findUnique({ where: { id } });

    if (!cv) {
      throw new NotFoundException('Không tìm thấy CV');
    }

    const isOwner = cv.candidateId === requester.id;
    const isAdmin = requester.role === 'ADMIN';

    if (!isOwner && !isAdmin) {
      if (requester.role === 'RECRUITER') {
        const hasApplied = await this.prisma.application.findFirst({
          where: {
            cvId: cv.id,
            job: { company: { ownerId: requester.id } },
          },
        });

        if (!hasApplied) {
          throw new ForbiddenException('Bạn không có quyền tải xuống CV này');
        }
      } else {
        throw new ForbiddenException('Bạn không có quyền tải xuống CV này');
      }
    }

    const storedFile = await this.storageService.getFile(cv.fileKey);

    return { cv, storedFile };
  }

  async update(id: string, candidateId: string, dto: UpdateCvDto) {
    let trimmedName: string | undefined;
    if (dto.name !== undefined) {
      trimmedName = dto.name.trim().normalize('NFC');
      if (!trimmedName) {
        throw new BadRequestException('Tên CV không được để trống');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockCandidateForCvMutation(tx, candidateId);

      const currentCv = await tx.cv.findUnique({
        where: { id },
        select: { id: true, candidateId: true, isDefault: true },
      });

      if (!currentCv) {
        throw new NotFoundException('Không tìm thấy thông tin CV');
      }

      if (currentCv.candidateId !== candidateId) {
        throw new ForbiddenException('Bạn không có quyền truy cập CV này');
      }

      if (dto.isDefault === false && currentCv.isDefault) {
        throw new BadRequestException(
          'Không thể bỏ đặt mặc định trực tiếp. Vui lòng chọn một CV khác làm mặc định',
        );
      }

      if (dto.isDefault === true) {
        await tx.cv.updateMany({
          where: { candidateId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.cv.update({
        where: { id },
        data: {
          ...(trimmedName !== undefined && { name: trimmedName }),
          ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
        },
        select: cvSelect,
      });
    });
  }

  async setDefault(id: string, candidateId: string) {
    return this.update(id, candidateId, { isDefault: true });
  }

  async delete(id: string, candidateId: string) {
    let deletedFileKey: string;
    try {
      deletedFileKey = await this.prisma.$transaction(async (tx) => {
        await this.lockCandidateForCvMutation(tx, candidateId);

        const cv = await tx.cv.findUnique({
          where: { id },
          select: {
            id: true,
            candidateId: true,
            isDefault: true,
            fileKey: true,
          },
        });

        if (!cv) {
          throw new NotFoundException('Không tìm thấy thông tin CV');
        }

        if (cv.candidateId !== candidateId) {
          throw new ForbiddenException('Bạn không có quyền truy cập CV này');
        }

        const activeApplicationsCount = await tx.application.count({
          where: { cvId: id },
        });

        if (activeApplicationsCount > 0) {
          throw new BadRequestException(
            'Không thể xóa CV này vì đã được sử dụng trong đơn ứng tuyển',
          );
        }

        await tx.cv.delete({ where: { id } });

        if (cv.isDefault) {
          const nextDefaultCv = await tx.cv.findFirst({
            where: { candidateId },
            orderBy: { createdAt: 'desc' },
            select: { id: true },
          });

          if (nextDefaultCv) {
            await tx.cv.update({
              where: { id: nextDefaultCv.id },
              data: { isDefault: true },
            });
          }
        }

        return cv.fileKey;
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new BadRequestException(
          'Không thể xóa CV này vì đã được sử dụng trong đơn ứng tuyển',
        );
      }
      throw error;
    }

    try {
      await this.storageService.delete(deletedFileKey);
    } catch (error: unknown) {
      this.logger.warn(
        `Không thể xóa file CV vật lý (${deletedFileKey}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    return { message: 'Đã xóa CV thành công' };
  }
}
