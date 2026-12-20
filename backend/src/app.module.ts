import {
  Module,
  ValidationPipe,
  MiddlewareConsumer,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE, APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { validateEnv } from './config/env.validation';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { CompaniesModule } from './companies/companies.module';
import { AuthModule } from './auth/auth.module';
import { JobsModule } from './jobs/jobs.module';
import { AdminModule } from './admin/admin.module';
import { JobReportsModule } from './job-reports/job-reports.module';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { NotificationsModule } from './notifications/notifications.module';
import { StorageModule } from './common/storage';
import { CandidatesModule } from './candidates/candidates.module';
import { CvsModule } from './cvs/cvs.module';
import { ApplicationsModule } from './applications/applications.module';
import { InterviewsModule } from './interviews/interviews.module';
import { requestContextMiddleware } from './audit/request-context';
import { AuditModule } from './audit/audit.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    PrismaModule,
    UsersModule,
    CompaniesModule,
    AuthModule,
    JobsModule,
    AdminModule,
    JobReportsModule,
    NotificationsModule,
    StorageModule,
    CandidatesModule,
    CvsModule,
    ApplicationsModule,
    InterviewsModule,
    AuditModule,
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }], // mặc định: 100 request/phút/IP
      errorMessage: 'Quá nhiều yêu cầu, vui lòng thử lại sau',
      skipIf: () => process.env.NODE_ENV === 'test',
    }),
  ],
  controllers: [AppController, HealthController],
  providers: [
    AppService,
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true, // bỏ field không khai báo trong DTO
        forbidNonWhitelisted: true, // gửi field lạ thì báo lỗi 400
        transform: true, // tự ép kiểu theo DTO
      }),
    },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Đăng ký ở đây (sau bộ đọc body) để ngữ cảnh không bị mất ở các request POST
    consumer
      .apply(requestContextMiddleware)
      .forRoutes({ path: '{*splat}', method: RequestMethod.ALL });
  }
}
