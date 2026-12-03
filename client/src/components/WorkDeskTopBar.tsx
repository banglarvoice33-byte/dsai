import { Menu, SquarePen, type LucideIcon } from "lucide-react";
import { Link } from "wouter";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type TopBarItem = { id: string; label: string; href: string; icon: LucideIcon };

type WorkDeskTopBarProps = { items: TopBarItem[]; onNewTask: () => void };

export default function WorkDeskTopBar({ items, onNewTask }: WorkDeskTopBarProps) {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-[#e2e8e2] bg-white/95 px-3 backdrop-blur">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="মেনু খুলুন" className="grid h-11 w-11 place-items-center rounded-full text-[#42594b] hover:bg-[#f1f5f1]">
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          {items.map(item => {
            const Icon = item.icon;
            return (
              <DropdownMenuItem key={item.id} asChild className="min-h-11 gap-3">
                <Link href={item.href}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </Link>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <Link href="/workspace" className="font-semibold tracking-tight text-[#1d3028]">DSAI</Link>
      <button type="button" onClick={onNewTask} aria-label="নতুন কাজ শুরু করুন" className="grid h-11 w-11 place-items-center rounded-full text-[#42594b] hover:bg-[#f1f5f1]">
        <SquarePen className="h-5 w-5" aria-hidden="true" />
      </button>
    </header>
  );
}
