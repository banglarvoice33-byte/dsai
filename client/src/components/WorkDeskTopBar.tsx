import { Menu, SquarePen, type LucideIcon } from "lucide-react";
import { Link } from "wouter";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type TopBarItem = { id: string; label: string; href: string; icon: LucideIcon };

type WorkDeskTopBarProps = { items: TopBarItem[]; onNewTask: () => void; onOpenHistory?: () => void; label?: string };

/** Desktop top bar. Phones keep the Work Desk panel's own mobile header, so there is never a second menu bar. */
export default function WorkDeskTopBar({ items, onNewTask, onOpenHistory, label }: WorkDeskTopBarProps) {
  return (
    <header aria-label={label} className="sticky top-0 z-40 hidden h-14 items-center justify-between border-b border-[#e2e8e2] bg-white/95 px-3 backdrop-blur md:flex">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="মেনু খুলুন" className="grid h-11 w-11 place-items-center rounded-full text-[#42594b] hover:bg-[#f1f5f1]">
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          {items.map(item => {
            const Icon = item.icon;
            const content = (
              <>
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </>
            );
            const action = item.id === "new-task" ? onNewTask : item.id === "history" ? onOpenHistory : undefined;
            if (action) return <DropdownMenuItem key={item.id} onSelect={action} className="min-h-11 gap-3">{content}</DropdownMenuItem>;
            return (
              <DropdownMenuItem key={item.id} asChild className="min-h-11 gap-3">
                {item.href.startsWith("#") ? <a href={item.href}>{content}</a> : <Link href={item.href}>{content}</Link>}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <Link href="/workspace" className="inline-flex min-h-11 items-center gap-2 font-semibold tracking-tight text-[#1d3028]">
        <span className="grid h-7 w-7 place-items-center rounded-xl bg-[#176b4b] text-sm font-bold text-white" aria-hidden="true">D</span>
        <span>DSAI <span className="font-normal text-[#728078]">/ Work Desk</span></span>
      </Link>
      <button type="button" onClick={onNewTask} aria-label="নতুন কাজ শুরু করুন" className="grid h-11 w-11 place-items-center rounded-full text-[#42594b] hover:bg-[#f1f5f1]">
        <SquarePen className="h-5 w-5" aria-hidden="true" />
      </button>
    </header>
  );
}
