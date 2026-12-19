export function PageHeading({ title, intro }: { title: string; intro?: string }) {
  return (
    <div className="mb-5 sm:mb-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {intro && <p className="mt-2 text-muted sm:text-base">{intro}</p>}
    </div>
  );
}
