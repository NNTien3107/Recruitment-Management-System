import { Module } from '@nestjs/common';
import { InterviewsModule } from '../interviews/interviews.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ApplicationsController } from './applications.controller';
import { ApplicationsService } from './applications.service';
import { RecruiterApplicationsController } from './recruiter-applications.controller';

@Module({
  imports: [NotificationsModule, InterviewsModule],
  controllers: [ApplicationsController, RecruiterApplicationsController],
  providers: [ApplicationsService],
  exports: [ApplicationsService],
})
export class ApplicationsModule {}
