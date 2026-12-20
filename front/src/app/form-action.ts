// One write at a time per form. Never display server responses containing personal data.
export class FormAction {
  pending = false;
  error = '';

  async run(message: string, operation: () => Promise<void>): Promise<void> {
    if (this.pending) return;

    this.pending = true;
    this.error = '';
    try {
      await operation();
    } catch {
      this.error = message;
    } finally {
      this.pending = false;
    }
  }
}
