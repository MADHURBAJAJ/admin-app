"use client"

import * as React from "react"
import { useId } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

type TabsContextType = { baseId: string } | null;
const TabsContext = React.createContext<TabsContextType>(null);

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  const baseId = useId();

  return (
    <TabsContext.Provider value={{ baseId }}>
      <TabsPrimitive.Root
        data-slot="tabs"
        className={cn("flex flex-col gap-2", className)}
        {...props}
      />
    </TabsContext.Provider>
  )
}

function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        "bg-muted text-muted-foreground inline-flex h-9 w-fit items-center justify-center rounded-lg p-[3px]",
        className
      )}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const ctx = React.useContext(TabsContext);
  const base = ctx?.baseId ?? "";
  // compute deterministic ids using React's useId-based base
  const value = (props as any).value ?? "";
  const triggerId = `radix-${base}-trigger-${String(value)}`;
  const contentId = `radix-${base}-content-${String(value)}`;

  return (
    <TabsPrimitive.Trigger
      id={triggerId}
      aria-controls={contentId}
      data-slot="tabs-trigger"
      className={cn(
        "data-[state=active]:bg-background dark:data-[state=active]:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:outline-ring dark:data-[state=active]:border-input dark:data-[state=active]:bg-input/30 text-foreground dark:text-muted-foreground inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap transition-[color,box-shadow] focus-visible:ring-[3px] focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:shadow-sm [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  const ctx = React.useContext(TabsContext);
  const base = ctx?.baseId ?? "";
  const value = (props as any).value ?? "";
  const contentId = `radix-${base}-content-${String(value)}`;
  const triggerId = `radix-${base}-trigger-${String(value)}`;

  return (
    <TabsPrimitive.Content
      id={contentId}
      aria-labelledby={triggerId}
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
