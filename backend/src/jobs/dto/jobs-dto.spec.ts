import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { JobLevel, JobStatus, JobType } from '@prisma/client';
import { CreateJobDto } from './create-job.dto';
import { UpdateJobDto } from './update-job.dto';

describe('Jobs DTO ValidationPipe (C1, H1)', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  const validCreateBody = {
    title: 'Backend Engineer',
    description: 'Build scalable APIs with NestJS and PostgreSQL',
    location: 'Hà Nội',
    skills: ['NestJS', 'PostgreSQL'],
    jobType: JobType.FULL_TIME,
    level: JobLevel.SENIOR,
  };

  it('CreateJobDto từ chối status APPROVED', async () => {
    await expect(
      pipe.transform(
        { ...validCreateBody, status: JobStatus.APPROVED },
        { type: 'body', metatype: CreateJobDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('CreateJobDto chấp nhận status DRAFT hoặc PENDING hoặc bỏ trống', async () => {
    const omitted = (await pipe.transform(validCreateBody, {
      type: 'body',
      metatype: CreateJobDto,
    })) as CreateJobDto;
    expect(omitted.status).toBeUndefined();

    const pending = (await pipe.transform(
      { ...validCreateBody, status: JobStatus.PENDING },
      { type: 'body', metatype: CreateJobDto },
    )) as CreateJobDto;
    expect(pending.status).toBe(JobStatus.PENDING);
  });

  it('UpdateJobDto chỉ gửi deadline không bị tự động gán status = DRAFT', async () => {
    const transformed = (await pipe.transform(
      { deadline: '2027-06-01T00:00:00.000Z' },
      { type: 'body', metatype: UpdateJobDto },
    )) as Record<string, unknown>;

    expect(transformed.status).toBeUndefined();
    expect(transformed.deadline).toBeInstanceOf(Date);
  });

  it('UpdateJobDto từ chối trường status khi gửi trong body PATCH', async () => {
    await expect(
      pipe.transform(
        { title: 'Updated Title', status: JobStatus.APPROVED },
        { type: 'body', metatype: UpdateJobDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
