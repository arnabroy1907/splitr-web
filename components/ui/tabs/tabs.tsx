"use client"

import React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import clsx from "clsx"
import styles from "./tabs.module.css"

export const Tabs = TabsPrimitive.Root

export function TabsList({ className, children, ...props }: TabsPrimitive.TabsListProps) {
  return (
    <TabsPrimitive.List className={clsx(styles.list, className)} {...props}>
      {children}
    </TabsPrimitive.List>
  )
}

export function TabsTrigger({ className, children, ...props }: TabsPrimitive.TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger className={clsx(styles.trigger, className)} {...props}>
      {children}
    </TabsPrimitive.Trigger>
  )
}

export function TabsContent({ className, children, ...props }: TabsPrimitive.TabsContentProps) {
  return (
    <TabsPrimitive.Content className={clsx(styles.content, className)} {...props}>
      {children}
    </TabsPrimitive.Content>
  )
}
