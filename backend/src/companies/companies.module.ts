import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';
import { TrustService } from './trust.service';

@Module({
  imports: [NotificationsModule],
  controllers: [CompaniesController],
  providers: [CompaniesService, TrustService],
  exports: [CompaniesService, TrustService], // Cho phép JobsModule, AdminModule và JobReportsModule sử dụng
})
export class CompaniesModule {}
