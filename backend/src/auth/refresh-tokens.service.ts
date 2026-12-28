import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

export type RotateTokenResult =
  { status: 'ROTATED'; rawToken: string } | { status: 'LOCKED' } | { status: 'ALREADY_REVOKED' };

const DAY_MS = 24 * 60 * 60 * 1000;

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

@Injectable()
export class RefreshTokensService {
  readonly ttlMs: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.ttlMs = config.get<number>('REFRESH_TOKEN_TTL_DAYS', 7) * DAY_MS;
  }

  /** Tạo token mới, lưu hash, trả về chuỗi gốc (chỉ lộ một lần duy nhất). */
  async issue(userId: string, familyId: string = randomUUID()): Promise<string> {
    const raw = randomBytes(48).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + this.ttlMs),
      },
    });
    return raw;
  }

  findByRaw(raw: string) {
    return this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(raw) },
      include: { user: true },
    });
  }

  /** Thu hồi nếu còn hiệu lực. Trả true chỉ với MỘT lời gọi thắng cuộc (an toàn khi gọi song song). */
  async revokeIfActive(id: string): Promise<boolean> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count === 1;
  }

  async revokeByRaw(raw: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(raw), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string, tx?: Prisma.TransactionClient): Promise<void> {
    const db = tx ?? this.prisma;
    await db.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Xoay refresh token nguyên tử trong một transaction (H2):
   * khóa hàng User (FOR UPDATE) để tuần tự hóa với thao tác khóa tài khoản,
   * đảm bảo không phát hành token mới sau khi tài khoản đã bị khóa.
   */
  async rotateIfActiveAndUnlocked(
    tokenId: string,
    userId: string,
    familyId: string,
  ): Promise<RotateTokenResult> {
    return this.prisma.$transaction(async (tx) => {
      const [lockedUser] = await tx.$queryRaw<Array<{ isLocked: boolean }>>`
        SELECT "isLocked" FROM "users" WHERE "id" = ${userId} FOR UPDATE
      `;

      if (!lockedUser || lockedUser.isLocked) {
        await this.revokeAllForUser(userId, tx);
        return { status: 'LOCKED' };
      }

      const { count } = await tx.refreshToken.updateMany({
        where: { id: tokenId, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { revokedAt: new Date() },
      });

      if (count !== 1) {
        return { status: 'ALREADY_REVOKED' };
      }

      const rawToken = randomBytes(48).toString('base64url');
      await tx.refreshToken.create({
        data: {
          userId,
          familyId,
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + this.ttlMs),
        },
      });

      return { status: 'ROTATED', rawToken };
    });
  }
}
