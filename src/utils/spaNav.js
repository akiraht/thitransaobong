/**
 * Điều hướng SPA gọn nhẹ giữa Thị Trấn chính (/) và các trang Mini-Game (/minigame/*)
 * mà không gây hard reload trang trắng trên Mobile/PWA.
 */
export const SPA_NAVIGATE_EVENT = 'ttsb:navigate';

export function navigateSpa(targetPath) {
  if (typeof window === 'undefined') return;
  const nextPath = targetPath || '/';
  if (window.location.pathname !== nextPath) {
    window.history.pushState({}, '', nextPath);
  }
  window.dispatchEvent(new CustomEvent(SPA_NAVIGATE_EVENT, { detail: { path: nextPath } }));
}

export function createSpaLinkHandler(targetPath) {
  return (e) => {
    // Giữ nguyên hành vi mở tab mới nếu người dùng Ctrl/Cmd/Shift + Click
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigateSpa(targetPath);
  };
}
