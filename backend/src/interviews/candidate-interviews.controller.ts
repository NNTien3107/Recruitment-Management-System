import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { InterviewsService } from './interviews.service';

@ApiTags('candidate-interviews')
@Auth(Role.CANDIDATE)
@Controller('candidate/interviews')
export class CandidateInterviewsController {
  constructor(private readonly interviews: InterviewsService) {}

  @Get()
  @ApiOperation({ summary: 'Xem lịch phỏng vấn của ứng viên đang đăng nhập (UC26, FR-14)' })
  findMine(@CurrentUser('id') candidateId: string, @Query() query: PaginationQueryDto) {
    return this.interviews.findMine(candidateId, query);
  }
}
