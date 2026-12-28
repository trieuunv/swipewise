let show: (text: string, tone: 'info' | 'error') => void = () => undefined;
export const setToastRenderer = (renderer: typeof show) => void (show = renderer);
export const toast = (text: string, tone: 'info' | 'error' = 'info') => show(text, tone);
export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
