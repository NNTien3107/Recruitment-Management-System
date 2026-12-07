import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CandidateProfile, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  EducationItemDto,
  ExperienceItemDto,
  UpdateCandidateProfileDto,
} from './dto/update-candidate-profile.dto';

@Injectable()
export class CandidatesService {
  constructor(private readonly prisma: PrismaService) {}

  private formatProfile(profile: CandidateProfile | null) {
    if (!profile) {
      return {
        id: null,
        phone: null,
        address: null,
        title: null,
        bio: null,
        skills: [],
        experience: [],
        education: [],
        avatarUrl: null,
      };
    }

    return {
      ...profile,
      skills: Array.isArray(profile.skills) ? profile.skills : [],
      experience: Array.isArray(profile.experience) ? profile.experience : [],
      education: Array.isArray(profile.education) ? profile.education : [],
    };
  }

  private sanitizeExperience(items: ExperienceItemDto[]): ExperienceItemDto[] {
    return items.map((item, idx) => {
      const company = (item.company ?? '').trim();
      const position = (item.position ?? '').trim();
      const startDate = (item.startDate ?? '').trim();

      if (!company || !position || !startDate) {
        throw new BadRequestException(
          `Mục kinh nghiệm #${idx + 1} không hợp lệ: cần nhập đầy đủ tên công ty, vị trí và thời gian bắt đầu`,
        );
      }

      return {
        company,
        position,
        startDate,
        ...(item.endDate !== undefined && { endDate: item.endDate.trim() }),
        ...(item.description !== undefined && { description: item.description.trim() }),
      };
    });
  }

  private sanitizeEducation(items: EducationItemDto[]): EducationItemDto[] {
    return items.map((item, idx) => {
      const school = (item.school ?? '').trim();

      if (!school) {
        throw new BadRequestException(
          `Mục học vấn #${idx + 1} không hợp lệ: tên trường không được để trống`,
        );
      }

      return {
        school,
        ...(item.degree !== undefined && { degree: item.degree.trim() }),
        ...(item.major !== undefined && { major: item.major.trim() }),
        ...(item.startDate !== undefined && { startDate: item.startDate.trim() }),
        ...(item.endDate !== undefined && { endDate: item.endDate.trim() }),
      };
    });
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        candidateProfile: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy thông tin ứng viên');
    }

    return {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      profile: this.formatProfile(user.candidateProfile),
    };
  }

  async updateProfile(userId: string, dto: UpdateCandidateProfileDto) {
    const normalizedFullName = dto.fullName !== undefined ? dto.fullName.trim() : undefined;
    if (normalizedFullName !== undefined && !normalizedFullName) {
      throw new BadRequestException('Họ và tên không được để trống');
    }

    const sanitizedSkills =
      dto.skills !== undefined
        ? Array.from(new Set(dto.skills.map((s) => s.trim()).filter(Boolean)))
        : undefined;

    const sanitizedExperience =
      dto.experience !== undefined ? this.sanitizeExperience(dto.experience) : undefined;

    const sanitizedEducation =
      dto.education !== undefined ? this.sanitizeEducation(dto.education) : undefined;

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        throw new NotFoundException('Không tìm thấy thông tin người dùng');
      }

      if (normalizedFullName !== undefined && normalizedFullName !== user.fullName) {
        await tx.user.update({
          where: { id: userId },
          data: { fullName: normalizedFullName },
        });
      }

      const profileData: Prisma.CandidateProfileUpdateInput = {
        ...(dto.phone !== undefined && { phone: dto.phone.trim() }),
        ...(dto.address !== undefined && { address: dto.address.trim() }),
        ...(dto.title !== undefined && { title: dto.title.trim() }),
        ...(dto.bio !== undefined && { bio: dto.bio.trim() }),
        ...(sanitizedSkills !== undefined && { skills: sanitizedSkills }),
        ...(sanitizedExperience !== undefined && {
          experience: sanitizedExperience as unknown as Prisma.InputJsonValue,
        }),
        ...(sanitizedEducation !== undefined && {
          education: sanitizedEducation as unknown as Prisma.InputJsonValue,
        }),
        ...(dto.avatarUrl !== undefined && { avatarUrl: dto.avatarUrl.trim() }),
      };

      const profileCreateData: Prisma.CandidateProfileCreateInput = {
        user: { connect: { id: userId } },
        phone: dto.phone !== undefined ? dto.phone.trim() : null,
        address: dto.address !== undefined ? dto.address.trim() : null,
        title: dto.title !== undefined ? dto.title.trim() : null,
        bio: dto.bio !== undefined ? dto.bio.trim() : null,
        skills: sanitizedSkills ?? [],
        experience: (sanitizedExperience as unknown as Prisma.InputJsonValue) ?? [],
        education: (sanitizedEducation as unknown as Prisma.InputJsonValue) ?? [],
        avatarUrl: dto.avatarUrl !== undefined ? dto.avatarUrl.trim() : null,
      };

      const updatedProfile = await tx.candidateProfile.upsert({
        where: { userId },
        update: profileData,
        create: profileCreateData,
      });

      const refreshedUser = await tx.user.findUnique({
        where: { id: userId },
        select: { fullName: true, email: true, role: true },
      });

      return {
        userId,
        email: refreshedUser?.email ?? user.email,
        fullName: refreshedUser?.fullName ?? normalizedFullName ?? user.fullName,
        role: refreshedUser?.role ?? user.role,
        profile: this.formatProfile(updatedProfile),
      };
    });
  }
}
