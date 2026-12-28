import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    if (process.env.SKIP_DATABASE_CONNECT === 'true') {
      this.logger.log('Database connection skipped (development mode)');
      return;
    }

    await this.$connect();
  }

  async onModuleDestroy() {
    if (process.env.SKIP_DATABASE_CONNECT === 'true') {
      return;
    }

    await this.$disconnect();
  }
}
