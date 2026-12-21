import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuditAction, AuditEntity } from '../audit/audit.constants';
import { AuditService } from '../audit/audit.service';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshTokensService } from './refresh-tokens.service';
import { JwtPayload } from './types/jwt-payload';

@Injectable()
export class AuthService {
  private dummyHash?: string;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly refreshTokens: RefreshTokensService,
    private readonly audit: AuditService,
  ) {}

  // UC01
  async register(dto: RegisterDto) {
    const user = await this.usersService.create({
      email: dto.email,
      password: dto.password,
      fullName: dto.fullName,
      role: dto.role ?? Role.CANDIDATE,
    });
    await this.audit.log({
      action: AuditAction.USER_REGISTERED,
      actorId: user.id,
      entityType: AuditEntity.USER,
      entityId: user.id,
      metadata: { role: user.role },
    });
    return user;
  }

  // UC02
  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email);

    const hash = user?.passwordHash ?? (await this.getDummyHash());
    const passwordOk = await argon2.verify(hash, dto.password);

    if (!user || !passwordOk) {
      await this.audit.log({
        action: AuditAction.LOGIN_FAILED,
        actorId: user?.id ?? null,
        entityType: AuditEntity.USER,
        entityId: user?.id,
        metadata: { email: dto.email },
      });
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }
    if (user.isLocked) {
      await this.audit.log({
        action: AuditAction.LOGIN_BLOCKED,
        actorId: user.id,
        entityType: AuditEntity.USER,
        entityId: user.id,
      });
      throw new ForbiddenException('Tài khoản đã bị khóa');
    }

    const tokens = await this.issueTokens(user);
    await this.audit.log({
      action: AuditAction.LOGIN_SUCCESS,
      actorId: user.id,
      entityType: AuditEntity.USER,
      entityId: user.id,
    });

    return {
      ...tokens, // accessToken + refreshToken (controller đưa refreshToken vào cookie)
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    };
  }

  // UC04: làm mới token (rotation + phát hiện dùng lại)
  async refresh(rawToken: string | undefined) {
    if (!rawToken) {
      throw new UnauthorizedException('Thiếu refresh token');
    }

    const stored = await this.refreshTokens.findByRaw(rawToken);
    if (!stored) {
      throw new UnauthorizedException('Refresh token không hợp lệ');
    }

    // Token đã thu hồi mà vẫn bị dùng: nghi bị đánh cắp, thu hồi cả phiên
    if (stored.revokedAt) {
      await this.refreshTokens.revokeFamily(stored.familyId);
      await this.logTokenReuse(stored.userId, stored.familyId, 'revoked_token_reused');
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }
    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Refresh token đã hết hạn');
    }
    if (stored.user.isLocked) {
      await this.revokeAllUserTokens(stored.userId);
      throw new ForbiddenException('Tài khoản đã bị khóa');
    }

    // Thu hồi token cũ và phát hành token mới nguyên tử cùng kiểm tra khóa tài khoản (H2)
    const rotation = await this.refreshTokens.rotateIfActiveAndUnlocked(
      stored.id,
      stored.userId,
      stored.familyId,
    );

    if (rotation.status === 'LOCKED') {
      throw new ForbiddenException('Tài khoản đã bị khóa');
    }

    if (rotation.status === 'ALREADY_REVOKED') {
      await this.refreshTokens.revokeFamily(stored.familyId);
      await this.logTokenReuse(stored.userId, stored.familyId, 'concurrent_use');
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    const payload: JwtPayload = {
      sub: stored.user.id,
      email: stored.user.email,
      role: stored.user.role,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    return { accessToken, refreshToken: rotation.rawToken };
  }

  // UC03
  async logout(rawToken: string | undefined) {
    if (!rawToken) return null;

    const stored = await this.refreshTokens.findByRaw(rawToken);
    await this.refreshTokens.revokeByRaw(rawToken);
    if (stored) {
      await this.audit.log({
        action: AuditAction.LOGOUT,
        actorId: stored.userId,
        entityType: AuditEntity.USER,
        entityId: stored.userId,
      });
    }
    return null;
  }

  /**
   * BR-06: thu hồi MỌI refresh token của một người dùng.
   * Module Admin (UC22) gọi hàm này trong cùng transaction khóa tài khoản.
   */
  revokeAllUserTokens(userId: string, tx?: Prisma.TransactionClient) {
    return tx
      ? this.refreshTokens.revokeAllForUser(userId, tx)
      : this.refreshTokens.revokeAllForUser(userId);
  }

  private logTokenReuse(userId: string, familyId: string, reason: string) {
    return this.audit.log({
      action: AuditAction.TOKEN_REUSE_DETECTED,
      actorId: userId,
      entityType: AuditEntity.USER,
      entityId: userId,
      metadata: { familyId, reason },
    });
  }

  private async issueTokens(user: { id: string; email: string; role: Role }, familyId?: string) {
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload),
      this.refreshTokens.issue(user.id, familyId),
    ]);
    return { accessToken, refreshToken };
  }

  private async getDummyHash() {
    this.dummyHash ??= await argon2.hash('dummy-password-for-timing');
    return this.dummyHash;
  }
}
