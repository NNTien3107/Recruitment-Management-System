import {
  Body,
  Controller,
  Get,
  Put,
  UnauthorizedException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CandidatesService } from './candidates.service';
import { UpdateCandidateProfileDto } from './dto/update-candidate-profile.dto';

@ApiTags('candidate')
@Auth(Role.CANDIDATE)
@Controller('candidate')
export class CandidatesController {
  constructor(private readonly candidatesService: CandidatesService) {}

  @Get('profile')
  @ApiOperation({ summary: 'Xem hồ sơ cá nhân của ứng viên (UC07)' })
  async getProfile(@CurrentUser('id') userId: string | undefined) {
    if (!userId) {
      throw new UnauthorizedException('Vui lòng đăng nhập');
    }
    return this.candidatesService.getProfile(userId);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Cập nhật hồ sơ cá nhân của ứng viên (UC07)' })
  async updateProfile(
    @CurrentUser('id') userId: string | undefined,
    @Body() dto: UpdateCandidateProfileDto,
  ) {
    if (!userId) {
      throw new UnauthorizedException('Vui lòng đăng nhập');
    }
    return this.candidatesService.updateProfile(userId, dto);
  }
}
