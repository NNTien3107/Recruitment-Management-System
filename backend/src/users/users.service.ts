import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { buildPaginated } from '../common/utils/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UpdateUserDto } from './dto/update-user.dto';

// Các cột được phép trả ra ngoài: KHÔNG có passwordHash
export const userSelect = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  isLocked: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto) {
    if (dto.role === Role.ADMIN) {
      throw new ForbiddenException('Không được phép tạo tài khoản Quản trị viên qua API');
    }

    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Email đã được sử dụng'); // BR-01
    }

    const passwordHash = await argon2.hash(dto.password);
    return this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        role: dto.role,
      },
      select: userSelect,
    });
  }

  async findAll(query: QueryUsersDto) {
    const { page, pageSize, keyword, role } = query;

    const where: Prisma.UserWhereInput = {
      ...(role && { role }),
      ...(keyword && {
        OR: [
          { email: { contains: keyword, mode: 'insensitive' } },
          { fullName: { contains: keyword, mode: 'insensitive' } },
        ],
      }),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: userSelect,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return buildPaginated(items, total, page, pageSize);
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: userSelect });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    return user;
  }

  async update(id: string, dto: UpdateUserDto, actorId?: string) {
    const existing = await this.findOne(id); // báo 404 rõ ràng nếu không tồn tại

    if (dto.role !== undefined && dto.role !== existing.role) {
      if (dto.role === Role.ADMIN) {
        throw new ForbiddenException('Không được phép nâng quyền lên Quản trị viên qua API');
      }
      if (actorId && actorId === id) {
        throw new BadRequestException('Không thể tự thay đổi vai trò của chính mình');
      }

      if (existing.role === Role.ADMIN) {
        const activeAdmins = await this.prisma.user.count({
          where: { role: Role.ADMIN, isLocked: false },
        });
        if (activeAdmins <= 1) {
          throw new BadRequestException('Không thể hạ quyền Quản trị viên cuối cùng của hệ thống');
        }
      }

      const [ownedCompany, applicationCount] = await Promise.all([
        this.prisma.company.findUnique({ where: { ownerId: id }, select: { id: true } }),
        this.prisma.application.count({ where: { candidateId: id } }),
      ]);

      if (ownedCompany) {
        throw new ConflictException('Không thể đổi vai trò khi tài khoản đã sở hữu công ty');
      }
      if (applicationCount > 0) {
        throw new ConflictException('Không thể đổi vai trò khi tài khoản đã có đơn ứng tuyển');
      }
    }

    return this.prisma.user.update({ where: { id }, data: dto, select: userSelect });
  }

  // Dành cho AuthService (bước 7): cần passwordHash nên KHÔNG dùng userSelect
  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }
}
