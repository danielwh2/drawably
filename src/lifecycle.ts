// A later attachment can own the very same classes and inline values.
export class SketchLifetime {
  destroyed = false;

  onDestroy(cleanup: () => void) {
    return () => {
      if (this.destroyed) return;
      this.destroyed = true;
      cleanup();
    };
  }
}
