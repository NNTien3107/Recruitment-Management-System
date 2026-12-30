import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let statusCode: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Lỗi hệ thống';
    let error: string | undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else {
        const b = body as { message?: string | string[]; error?: string };
        message = b.message ?? exception.message;
        error = b.error;
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002': // vi phạm unique
          statusCode = HttpStatus.CONFLICT;
          message = 'Dữ liệu đã tồn tại';
          error = 'Conflict';
          break;
        case 'P2003': // vi phạm khóa ngoại
          statusCode = HttpStatus.CONFLICT;
          message = 'Không thể thực hiện vì dữ liệu đang được liên kết';
          error = 'Conflict';
          break;
        case 'P2000': // dữ liệu vượt độ dài cột
        case 'P2023': // định dạng ID không hợp lệ
          statusCode = HttpStatus.BAD_REQUEST;
          message = 'Dữ liệu đầu vào không hợp lệ';
          error = 'Bad Request';
          break;
        case 'P2025': // không tìm thấy bản ghi
          statusCode = HttpStatus.NOT_FOUND;
          message = 'Không tìm thấy dữ liệu';
          error = 'Not Found';
          break;
      }
    }

    if (statusCode >= 500) {
      this.logger.error(
        `${req.method} ${req.path}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    if (res.headersSent) {
      return;
    }

    res.status(statusCode).json({
      success: false,
      statusCode,
      message,
      error,
      path: req.path,
      timestamp: new Date().toISOString(),
    });
  }
}
