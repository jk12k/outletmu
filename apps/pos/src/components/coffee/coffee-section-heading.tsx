type CoffeeSectionHeadingProps = {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "left" | "center";
};

export function CoffeeSectionHeading({ eyebrow, title, description, align = "center" }: CoffeeSectionHeadingProps) {
  return (
    <div className={align === "center" ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#d7b985]">{eyebrow}</p>
      <h2 className="mt-3 text-balance text-3xl font-black leading-tight tracking-normal text-[#fff7e8] sm:text-4xl lg:text-5xl">
        {title}
      </h2>
      {description ? <p className="mt-4 text-base leading-7 text-[#efe0c3]/72 sm:text-lg">{description}</p> : null}
    </div>
  );
}
