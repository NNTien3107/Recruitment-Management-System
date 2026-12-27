import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ExpandableText } from './ExpandableText';

describe('ExpandableText', () => {
  it('không hiện nút Xem thêm khi nội dung ngắn hơn hoặc bằng 8 dòng', () => {
    const shortText = 'Dòng 1\nDòng 2\nDòng 3';
    render(<ExpandableText text={shortText} maxLines={8} resetKey="job-1" />);

    expect(screen.getByText(/Dòng 1/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xem thêm/i })).not.toBeInTheDocument();
  });

  it('hiện nút Xem thêm khi nội dung vượt 8 dòng và chuyển đổi qua lại sang Thu gọn', () => {
    const longText = Array.from({ length: 12 }, (_, idx) => `Nội dung mô tả dòng ${idx + 1}`).join(
      '\n',
    );
    render(<ExpandableText text={longText} maxLines={8} resetKey="job-1" />);

    const expandBtn = screen.getByRole('button', { name: /Xem thêm/i });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(expandBtn);
    const collapseBtn = screen.getByRole('button', { name: /Thu gọn/i });
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(collapseBtn);
    expect(screen.getByRole('button', { name: /Xem thêm/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('tự động thu gọn lại khi resetKey thay đổi (chuyển sang tin khác)', () => {
    const longText = Array.from({ length: 12 }, (_, idx) => `Dòng chi tiết ${idx + 1}`).join('\n');
    const { rerender } = render(<ExpandableText text={longText} maxLines={8} resetKey="job-1" />);

    fireEvent.click(screen.getByRole('button', { name: /Xem thêm/i }));
    expect(screen.getByRole('button', { name: /Thu gọn/i })).toBeInTheDocument();

    rerender(<ExpandableText text={longText} maxLines={8} resetKey="job-2" />);
    expect(screen.getByRole('button', { name: /Xem thêm/i })).toBeInTheDocument();
  });
});
