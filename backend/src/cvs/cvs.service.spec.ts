import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Readable } from 'stream';
import { StorageService } from '../common/storage';
import { PrismaService } from '../prisma/prisma.service';
import { CvsService } from './cvs.service';

type UploadFile = Parameters<CvsService['upload']>[1];

type AsyncMock = jest.MockedFunction<(...args: unknown[]) => Promise<unknown>>;

type TransactionCallback = (transaction: MockPrisma) => Promise<unknown>;

type MockPrisma = {
  $transaction: jest.MockedFunction<(callback: TransactionCallback) => Promise<unknown>>;
  cv: {
    create: AsyncMock;
    findUnique: AsyncMock;
    findFirst: AsyncMock;
    findMany: AsyncMock;
    update: AsyncMock;
    updateMany: AsyncMock;
    delete: AsyncMock;
    count: AsyncMock;
  };
  application: {
    count: AsyncMock;
    findFirst: AsyncMock;
  };
};

function buildZipBuffer(entries: Array<{ name: string; content?: string }>): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.content ?? '', 'utf8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);

    localParts.push(localHeader, nameBuf, dataBuf);

    const cdHeader = Buffer.alloc(46);
    cdHeader.writeUInt32LE(0x02014b50, 0);
    cdHeader.writeUInt16LE(20, 4);
    cdHeader.writeUInt16LE(20, 6);
    cdHeader.writeUInt32LE(dataBuf.length, 20);
    cdHeader.writeUInt32LE(dataBuf.length, 24);
    cdHeader.writeUInt16LE(nameBuf.length, 28);
    cdHeader.writeUInt32LE(localOffset, 42);

    cdParts.push(cdHeader, nameBuf);
    localOffset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const cdBuffer = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuffer.length, 12);
  eocd.writeUInt32LE(localOffset, 16);

  return Buffer.concat([...localParts, cdBuffer, eocd]);
}

function createValidDocxBuffer(): Buffer {
  return buildZipBuffer([
    { name: '[Content_Types].xml', content: '<Types></Types>' },
    { name: 'word/document.xml', content: '<w:document></w:document>' },
  ]);
}

describe('CvsService', () => {
  let service: CvsService;

  const mockPrisma: MockPrisma = {
    $transaction: jest.fn(),
    cv: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    application: {
      count: jest.fn(),
      findFirst: jest.fn(),
    },
  };

  const mockStorageService = {
    upload: jest.fn(),
    getFile: jest.fn(),
    delete: jest.fn(),
  };

  const createMockFile = (
    buffer: Buffer,
    originalname: string,
    mimetype = 'application/octet-stream',
  ): UploadFile =>
    ({
      fieldname: 'file',
      originalname,
      encoding: '7bit',
      mimetype,
      size: buffer.length,
      buffer,
      stream: new Readable(),
      destination: '',
      filename: '',
      path: '',
    }) as UploadFile;

  beforeEach(async () => {
    jest.clearAllMocks();

    mockPrisma.application.count.mockResolvedValue(0);
    mockPrisma.cv.findFirst.mockResolvedValue(null);
    mockStorageService.delete.mockResolvedValue(undefined);

    mockPrisma.$transaction.mockImplementation((callback) => callback(mockPrisma));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CvsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StorageService, useValue: mockStorageService },
      ],
    }).compile();

    service = module.get<CvsService>(CvsService);
  });

  describe('upload', () => {
    it('upload CV file PDF hợp lệ thành công và truyền extension đã xác thực vào StorageService', async () => {
      const validPdfBuffer = Buffer.from('%PDF-1.4 sample content');
      const mockFile = createMockFile(validPdfBuffer, 'NguyenVanA_Resume.pdf');

      mockStorageService.upload.mockResolvedValue({
        key: 'cvs/uuid-123.pdf',
        filename: 'uuid-123.pdf',
        path: '/uploads/cvs/uuid-123.pdf',
        size: validPdfBuffer.length,
      });

      mockPrisma.cv.count.mockResolvedValue(0);
      mockPrisma.cv.create.mockResolvedValue({
        id: 'cv-1',
        candidateId: 'cand-1',
        name: 'NguyenVanA_Resume.pdf',
        fileKey: 'cvs/uuid-123.pdf',
        mimeType: 'application/pdf',
        isDefault: true,
      });

      const result = await service.upload('cand-1', mockFile);

      expect(mockStorageService.upload).toHaveBeenCalledWith(
        expect.objectContaining({
          mimetype: 'application/pdf',
          originalname: 'NguyenVanA_Resume.pdf',
        }),
        { folder: 'cvs', extension: '.pdf' },
      );

      expect(mockPrisma.cv.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          isDefault: true,
          mimeType: 'application/pdf',
        }) as Record<string, unknown>,
        select: expect.any(Object) as Record<string, boolean>,
      });

      expect(result.id).toBe('cv-1');
    });

    it('upload CV file DOCX hợp lệ thành công dựa trên cấu trúc OOXML thực tế (không tin đuôi file client)', async () => {
      const validDocxBuffer = createValidDocxBuffer();
      const mockFile = createMockFile(validDocxBuffer, 'my-resume.bin');

      mockStorageService.upload.mockResolvedValue({
        key: 'cvs/uuid-docx.docx',
        filename: 'uuid-docx.docx',
        path: '/uploads/cvs/uuid-docx.docx',
        size: validDocxBuffer.length,
      });

      mockPrisma.cv.count.mockResolvedValue(1);
      mockPrisma.cv.create.mockResolvedValue({
        id: 'cv-docx',
        candidateId: 'cand-1',
        name: 'my-resume.docx',
        originalName: 'my-resume.docx',
        fileKey: 'cvs/uuid-docx.docx',
        isDefault: false,
      });

      const result = await service.upload('cand-1', mockFile);

      expect(mockStorageService.upload).toHaveBeenCalledWith(
        expect.objectContaining({
          originalname: 'my-resume.docx',
          mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }),
        { folder: 'cvs', extension: '.docx' },
      );
      expect(result.id).toBe('cv-docx');
    });

    it('khôi phục đúng tên file tiếng Việt bị lỗi mã hóa Latin-1 từ Multer/Busboy và chuẩn hóa đuôi lưu trữ', async () => {
      const validPdfBuffer = Buffer.from('%PDF-1.7 Hồ sơ');
      const vietnameseName = 'Nguyễn Văn Ánh - Hồ sơ ứng tuyển.exe';
      const latin1Mojibake = Buffer.from(vietnameseName, 'utf8').toString('latin1');
      const mockFile = createMockFile(validPdfBuffer, latin1Mojibake);

      mockStorageService.upload.mockResolvedValue({
        key: 'cvs/uuid-vn.pdf',
        filename: 'uuid-vn.pdf',
        path: '/uploads/cvs/uuid-vn.pdf',
        size: validPdfBuffer.length,
      });

      mockPrisma.cv.count.mockResolvedValue(0);
      mockPrisma.cv.create.mockImplementation((args: unknown) => {
        const { data } = args as { data: Record<string, unknown> };
        return Promise.resolve({ id: 'cv-vn', ...data });
      });

      const result = (await service.upload('cand-1', mockFile)) as {
        originalName: string;
        name: string;
      };

      expect(mockStorageService.upload).toHaveBeenCalledWith(
        expect.objectContaining({
          originalname: 'Nguyễn Văn Ánh - Hồ sơ ứng tuyển.pdf',
        }),
        { folder: 'cvs', extension: '.pdf' },
      );
      expect(result.originalName).toBe('Nguyễn Văn Ánh - Hồ sơ ứng tuyển.pdf');
      expect(result.name).toBe('Nguyễn Văn Ánh - Hồ sơ ứng tuyển.pdf');
    });

    it('từ chối file ZIP thông thường hoặc XLSX giả mạo đuôi .docx', async () => {
      const fakeZipAsDocx = createMockFile(
        buildZipBuffer([{ name: 'archive/secret.txt', content: 'not a word doc' }]),
        'fake.docx',
      );
      const xlsxAsDocx = createMockFile(
        buildZipBuffer([
          { name: '[Content_Types].xml', content: '<Types></Types>' },
          { name: 'xl/workbook.xml', content: '<workbook/>' },
        ]),
        'spreadsheet.docx',
      );

      await expect(service.upload('cand-1', fakeZipAsDocx)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(service.upload('cand-1', xlsxAsDocx)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(mockStorageService.upload).not.toHaveBeenCalled();
    });

    it('từ chối file .doc cũ (OLE2) vì hệ thống chỉ hỗ trợ PDF và DOCX', async () => {
      const legacyDocBuffer = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
      const legacyDocFile = createMockFile(legacyDocBuffer, 'legacy.doc');

      await expect(service.upload('cand-1', legacyDocFile)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(mockStorageService.upload).not.toHaveBeenCalled();
    });

    it('từ chối file giả mạo đuôi extension có nội dung không phải PDF/DOCX', async () => {
      const fakeFile = createMockFile(
        Buffer.from('Plain text content masquerading as PDF'),
        'fake.pdf',
      );

      await expect(service.upload('cand-1', fakeFile)).rejects.toBeInstanceOf(BadRequestException);

      expect(mockStorageService.upload).not.toHaveBeenCalled();
    });

    it('từ chối file vượt quá kích thước tối đa 5MB', async () => {
      const oversizedBuffer = Buffer.alloc(6 * 1024 * 1024);
      oversizedBuffer.write('%PDF-', 0);

      const largeFile = createMockFile(oversizedBuffer, 'huge.pdf');

      await expect(service.upload('cand-1', largeFile)).rejects.toThrow(
        'Kích thước file CV không được vượt quá 5MB',
      );

      expect(mockStorageService.upload).not.toHaveBeenCalled();
    });
  });

  describe('getDownloadStream', () => {
    it('cho phép chủ sở hữu CV tải file', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-1',
        candidateId: 'user-cand',
        fileKey: 'cvs/test.pdf',
        originalName: 'cv.pdf',
      });

      mockStorageService.getFile.mockResolvedValue({
        stream: new Readable(),
        filename: 'test.pdf',
        filePath: '/uploads/cvs/test.pdf',
        size: 100,
      });

      const result = await service.getDownloadStream('cv-1', {
        id: 'user-cand',
        role: 'CANDIDATE',
      });

      expect(result.cv.id).toBe('cv-1');
      expect(mockStorageService.getFile).toHaveBeenCalledWith('cvs/test.pdf');
    });

    it('cho phép Recruiter sở hữu tin tuyển dụng mà ứng viên đã nộp CV tải file', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-1',
        candidateId: 'user-cand',
        fileKey: 'cvs/test.pdf',
        originalName: 'cv.pdf',
      });
      mockPrisma.application.findFirst.mockResolvedValue({ id: 'app-1' });
      mockStorageService.getFile.mockResolvedValue({
        stream: new Readable(),
        filename: 'test.pdf',
        filePath: '/uploads/cvs/test.pdf',
        size: 100,
      });

      const result = await service.getDownloadStream('cv-1', {
        id: 'recruiter-1',
        role: 'RECRUITER',
      });

      expect(result.cv.id).toBe('cv-1');
    });

    it('từ chối khi người dùng khác không có thẩm quyền cố tải CV', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-1',
        candidateId: 'user-cand',
        fileKey: 'cvs/test.pdf',
      });

      await expect(
        service.getDownloadStream('cv-1', {
          id: 'other-user',
          role: 'CANDIDATE',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(mockStorageService.getFile).not.toHaveBeenCalled();
    });

    it('báo lỗi NotFoundException khi CV không tồn tại', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue(null);

      await expect(service.getDownloadStream('unknown-cv', { id: 'u-1' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('delete', () => {
    it('xóa file khỏi ổ đĩa và xóa bản ghi DB', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-1',
        candidateId: 'cand-1',
        fileKey: 'cvs/file-to-delete.pdf',
        isDefault: false,
      });

      mockPrisma.application.count.mockResolvedValue(0);

      await service.delete('cv-1', 'cand-1');

      expect(mockStorageService.delete).toHaveBeenCalledWith('cvs/file-to-delete.pdf');

      expect(mockPrisma.cv.delete).toHaveBeenCalledWith({
        where: { id: 'cv-1' },
      });
      expect(mockPrisma.cv.update).not.toHaveBeenCalled();
    });

    it('tự động chuyển trạng thái mặc định sang CV mới nhất còn lại khi xóa CV mặc định', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-default',
        candidateId: 'cand-1',
        fileKey: 'cvs/default.pdf',
        isDefault: true,
      });
      mockPrisma.application.count.mockResolvedValue(0);
      mockPrisma.cv.findFirst.mockResolvedValue({ id: 'cv-remaining-newest' });

      await service.delete('cv-default', 'cand-1');

      expect(mockPrisma.cv.delete).toHaveBeenCalledWith({ where: { id: 'cv-default' } });
      expect(mockPrisma.cv.findFirst).toHaveBeenCalledWith({
        where: { candidateId: 'cand-1' },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      expect(mockPrisma.cv.update).toHaveBeenCalledWith({
        where: { id: 'cv-remaining-newest' },
        data: { isDefault: true },
      });
    });

    it('xóa CV mặc định cuối cùng mà không lỗi khi không còn CV nào khác', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-only',
        candidateId: 'cand-1',
        fileKey: 'cvs/only.pdf',
        isDefault: true,
      });
      mockPrisma.application.count.mockResolvedValue(0);
      mockPrisma.cv.findFirst.mockResolvedValue(null);

      await service.delete('cv-only', 'cand-1');

      expect(mockPrisma.cv.delete).toHaveBeenCalledWith({ where: { id: 'cv-only' } });
      expect(mockPrisma.cv.update).not.toHaveBeenCalled();
    });

    it('từ chối xóa nếu CV đã được sử dụng trong đơn ứng tuyển', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-1',
        candidateId: 'cand-1',
      });

      mockPrisma.application.count.mockResolvedValue(2);

      await expect(service.delete('cv-1', 'cand-1')).rejects.toThrow(
        'Không thể xóa CV này vì đã được sử dụng trong đơn ứng tuyển',
      );

      expect(mockStorageService.delete).not.toHaveBeenCalled();
      expect(mockPrisma.cv.delete).not.toHaveBeenCalled();
    });

    it('từ chối xóa nếu không phải chủ sở hữu CV', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-1',
        candidateId: 'cand-1',
      });

      await expect(service.delete('cv-1', 'other-cand')).rejects.toBeInstanceOf(ForbiddenException);

      expect(mockStorageService.delete).not.toHaveBeenCalled();
      expect(mockPrisma.cv.delete).not.toHaveBeenCalled();
    });
  });

  describe('setDefault', () => {
    it('cập nhật CV thành mặc định và bỏ cờ mặc định của CV cũ', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-2',
        candidateId: 'cand-1',
        isDefault: false,
      });

      await service.setDefault('cv-2', 'cand-1');

      expect(mockPrisma.cv.updateMany).toHaveBeenCalledWith({
        where: { candidateId: 'cand-1', isDefault: true },
        data: { isDefault: false },
      });

      expect(mockPrisma.cv.update).toHaveBeenCalledWith({
        where: { id: 'cv-2' },
        data: { isDefault: true },
        select: expect.any(Object) as Record<string, boolean>,
      });
    });
  });
});
