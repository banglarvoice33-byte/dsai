import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";

export type PolicySection = { title: string; body: string };

type PolicyPageProps = {
  eyebrow: string;
  title: string;
  intro: string;
  updated: string;
  sections: PolicySection[];
  related?: Array<{ label: string; href: string }>;
};

export default function PolicyPage({ eyebrow, title, intro, updated, sections, related = [] }: PolicyPageProps) {
  return (
    <main className="min-h-screen bg-[#f4f1e9] px-4 py-6 text-[#18241f] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-4xl">
        <header className="flex items-center justify-between border-b border-[#18241f]/15 pb-4">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-[#18241f]/65"><ArrowLeft size={16} /> মূল পৃষ্ঠা</Link>
          <span className="text-xs font-semibold uppercase tracking-[.2em] text-[#963a28]">DSAI</span>
        </header>
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-[#963a28]">{eyebrow}</p>
          <h1 className="mt-4 font-display text-4xl leading-tight sm:text-5xl">{title}</h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-[#18241f]/70">{intro}</p>
          <p className="mt-3 text-sm text-[#18241f]/55">{updated}</p>
        </section>
        <div className="space-y-3">
          {sections.map(section => (
            <article key={section.title} className="border border-[#18241f]/15 bg-white/60 p-6">
              <h2 className="font-display text-2xl">{section.title}</h2>
              <p className="mt-3 text-sm leading-7 text-[#18241f]/75">{section.body}</p>
            </article>
          ))}
        </div>
        {related.length > 0 && (
          <nav className="mt-8 flex flex-wrap gap-4 border-t border-[#18241f]/15 pt-5 text-sm font-semibold text-[#963a28]">
            {related.map(item => <Link key={item.href} href={item.href}>{item.label}</Link>)}
          </nav>
        )}
      </div>
    </main>
  );
}
