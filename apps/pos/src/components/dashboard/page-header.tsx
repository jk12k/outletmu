import { Badge } from "@/components/ui/badge";

type PageHeaderProps = {
  eyebrow?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
};

export function PageHeader({ eyebrow, title, description, action }: PageHeaderProps) {
  return (
    <div className="mb-4 flex min-w-0 flex-col gap-3 sm:mb-6 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0 max-w-3xl">
        {eyebrow ? <Badge className="mb-3">{eyebrow}</Badge> : null}
        <h1 className="text-xl font-semibold tracking-normal sm:text-3xl">{title}</h1>
        <p className="mt-1.5 text-sm leading-6 text-muted-foreground sm:mt-2">{description}</p>
      </div>
      {action ? <div className="w-full shrink-0 sm:w-auto sm:pt-1 [&>*]:w-full sm:[&>*]:w-auto">{action}</div> : null}
    </div>
  );
}
