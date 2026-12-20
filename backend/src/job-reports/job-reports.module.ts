import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { AuthModule } from '../auth/auth.module';
import { CompaniesModule } from '../companies/companies.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdminReportsController } from './admin-reports.controller';
import { JobReportsController } from './job-reports.controller';
import { JobReportsService } from './job-reports.service';

@Module({
  imports: [AuthModule, CompaniesModule, AdminModule, NotificationsModule],
  controllers: [JobReportsController, AdminReportsController],
  providers: [JobReportsService],
  exports: [JobReportsService],
})
export class JobReportsModule {}
