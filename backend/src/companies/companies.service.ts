import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { AuthUser } from '../auth/types/auth-user';
import { StorageService } from '../common/storage';
import { normalizeUploadedFilename } from '../common/utils/file-response';
import { buildPaginated } from '../common/utils/pagination';
import { getStartOfVietnamDay } from '../common/utils/vietnam-date';
import { validateImageFile } from '../common/validators/file-signature.validator';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { QueryCompaniesDto } from './dto/query-companies.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';

const COMPANY_LOGO_FOLDER = 'company-logos';
const SAFE_LOGO_FILENAME = /^[0-9a-f-]+\.(png|jpg|webp|gif)$/i;

@Injectable()
export class CompaniesService {
  private readonly logger = new Logger(CompaniesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  async create(dto: CreateCompanyDto) {
    if (!dto.ownerId) {
      throw new BadRequestException('Thiếu thông tin người sở hữu công ty (ownerId)');
    }

    // 1. Kiểm tra tài khoản người sở hữu
    const owner = await this.prisma.user.findUnique({ where: { id: dto.ownerId } });
    if (!owner) {
      throw new NotFoundException('Không tìm thấy tài khoản người sở hữu');
    }

    if (owner.role !== Role.RECRUITER) {
      throw new ForbiddenException('Chỉ tài khoản Recruiter mới có thể tạo công ty');
    }

    // 2. Ràng buộc 1-1: Mỗi recruiter chỉ sở hữu tối đa 1 công ty (UC13)
    const existing = await this.prisma.company.findUnique({ where: { ownerId: dto.ownerId } });
    if (existing) {
      throw new ConflictException('Mỗi nhà tuyển dụng chỉ được sở hữu một công ty');
    }

    try {
      return await this.prisma.company.create({
        data: {
          ownerId: dto.ownerId,
          name: dto.name,
          description: dto.description,
          website: dto.website,
          logoUrl: dto.logoUrl,
          address: dto.address,
          industry: dto.industry,
          size: dto.size,
        },
        include: {
          owner: {
            select: {
              id: true,
              email: true,
              fullName: true,
              role: true,
            },
          },
        },
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Mỗi nhà tuyển dụng chỉ được sở hữu một công ty');
      }
      throw error;
    }
  }

  async findAll(query: QueryCompaniesDto) {
    const { page, pageSize, keyword, industry, size } = query;

    const where: Prisma.CompanyWhereInput = {
      ...(industry && { industry: { equals: industry, mode: 'insensitive' } }),
      ...(size && { size: { equals: size, mode: 'insensitive' } }),
      ...(keyword && {
        OR: [
          { name: { contains: keyword, mode: 'insensitive' } },
          { address: { contains: keyword, mode: 'insensitive' } },
          { industry: { contains: keyword, mode: 'insensitive' } },
        ],
      }),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.company.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          _count: {
            select: {
              jobs: {
                where: {
                  status: 'APPROVED',
                  deletedAt: null,
                  OR: [{ deadline: null }, { deadline: { gte: getStartOfVietnamDay() } }],
                },
              },
            },
          },
        },
      }),
      this.prisma.company.count({ where }),
    ]);

    return buildPaginated(items, total, page, pageSize);
  }

  async findOne(id: string) {
    const company = await this.prisma.company.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        description: true,
        website: true,
        logoUrl: true,
        address: true,
        industry: true,
        size: true,
        isTrusted: true,
        trustedAt: true,
        createdAt: true,
        updatedAt: true,
        jobs: {
          where: {
            status: 'APPROVED',
            deletedAt: null,
            OR: [{ deadline: null }, { deadline: { gte: getStartOfVietnamDay() } }],
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!company) {
      throw new NotFoundException('Không tìm thấy thông tin công ty');
    }

    return company;
  }

  async findByOwnerId(ownerId: string) {
    const company = await this.prisma.company.findUnique({
      where: { ownerId },
      include: {
        jobs: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!company) {
      throw new NotFoundException('Tài khoản này chưa tạo thông tin công ty');
    }

    return company;
  }

  async update(id: string, dto: UpdateCompanyDto, currentUser?: AuthUser) {
    const company = await this.prisma.company.findUnique({
      where: { id },
      select: { id: true, ownerId: true, logoUrl: true },
    });

    if (!company) {
      throw new NotFoundException('Không tìm thấy thông tin công ty');
    }

    if (currentUser && currentUser.role !== Role.ADMIN && company.ownerId !== currentUser.id) {
      throw new ForbiddenException('Bạn chỉ có quyền cập nhật thông tin công ty của chính mình');
    }

    const updated = await this.prisma.company.update({
      where: { id },
      data: dto,
    });

    // M15: Dọn file logo cũ nội bộ chỉ sau khi cập nhật DB thành công
    if (
      dto.logoUrl !== undefined &&
      company.logoUrl &&
      company.logoUrl !== updated.logoUrl &&
      company.logoUrl.startsWith('/api/companies/logos/')
    ) {
      const oldFilename = decodeURIComponent(company.logoUrl.slice('/api/companies/logos/'.length));
      if (SAFE_LOGO_FILENAME.test(oldFilename)) {
        try {
          await this.storageService.delete(`${COMPANY_LOGO_FOLDER}/${oldFilename}`);
        } catch (error: unknown) {
          this.logger.warn(
            `Không thể xóa logo cũ (${oldFilename}): ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      }
    }

    return updated;
  }

  /**
   * Tải ảnh logo công ty lên StorageService (PNG/JPEG/WebP/GIF <= 2MB).
   */
  async uploadLogo(file?: {
    buffer?: Buffer;
    originalname?: string;
    size?: number;
    mimetype?: string;
  }) {
    const validated = validateImageFile(file);
    const normalizedName = normalizeUploadedFilename(file!.originalname, validated.extension);

    const uploadResult = await this.storageService.upload(
      {
        buffer: file!.buffer!,
        originalname: normalizedName,
        mimetype: validated.mimeType,
        size: file!.buffer!.length,
      },
      { folder: COMPANY_LOGO_FOLDER, extension: validated.extension },
    );

    return {
      key: uploadResult.key,
      filename: uploadResult.filename,
      size: uploadResult.size,
      mimeType: validated.mimeType,
      logoUrl: `/api/companies/logos/${encodeURIComponent(uploadResult.filename)}`,
    };
  }

  /**
   * Lấy stream ảnh logo công ty từ StorageService để phục vụ công khai.
   */
  async getLogoFile(filename: string) {
    if (!SAFE_LOGO_FILENAME.test(filename)) {
      throw new BadRequestException('Tên file logo không hợp lệ');
    }

    return this.storageService.getFile(`${COMPANY_LOGO_FOLDER}/${filename}`);
  }
}
