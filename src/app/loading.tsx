export default function RootLoading() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background text-foreground transition-colors">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-purple-600 dark:border-amber-400 border-t-transparent" />
    </div>
  );
}
