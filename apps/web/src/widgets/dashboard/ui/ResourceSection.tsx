"use client";
import {useInfiniteQuery} from "@tanstack/react-query";
import {ChevronRight} from "lucide-react";
import Link from "next/link";
import {useTranslations} from "next-intl";

import {filterParams,type ResourceFilters} from "@/shared/api/dashboard/resourceQuery";
import {Button,Carousel,CarouselContent,CarouselItem,CarouselNext,CarouselPrevious,Skeleton} from "@/shared/ui";

import {useGetWorkspacesQuery} from "@/entities/workspace";

import {sectionOptions,type Section} from "../model/sections";

import {ResourceCard} from "./ResourceCard";

export function ResourceSection({section,filters,full=false}:{section:Section;filters:ResourceFilters;full?:boolean}){
 const t=useTranslations();
 const query=useInfiniteQuery(sectionOptions(section,filters,full?24:9));
 const areas=useGetWorkspacesQuery({limit:100});
 const items=query.data?.pages.flatMap(page=>page.items)??[];
 const filtered=!!(filters.q||filters.access||filters.workspaceId);
 const cards=items.map(item=>{
   const row=item.kind==="board"?item.value.board:item.kind==="notebook"?item.value.notebook:item.value.workspace;
   const workspace="workspaceId" in row?areas.data?.items.find(w=>w.workspace.id===row.workspaceId)?.workspace.name:undefined;
   return <ResourceCard key={item.kind+row.id} item={item} workspaceName={workspace}/>
 });
 return <section aria-label={t("resources."+section)} className="space-y-3">{!full&&<div className="flex items-center justify-between"><h2 className="text-xl font-semibold">{t("resources."+section)}</h2><Button variant="link" asChild><Link href={"/dashboard/"+section+"?"+filterParams(filters)}>{t("view_all")}<ChevronRight/></Link></Button></div>}
 {query.isPending?<div aria-label={t("loading")} role="status" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">{[0,1,2].map(n=><Skeleton key={n} className="aspect-video"/>)}</div>:
 query.isError?<div role="alert">{t("errors.unknown_error")} <Button variant="link" onClick={()=>query.refetch()}>{t("errors.unavailable.retry")}</Button></div>:
 !cards.length?<p className="text-muted-foreground">{t(filtered?"resources.noResults":"resources.empty"+section)}</p>:
 full?<><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{cards}</div>{query.hasNextPage&&<Button variant="outline" disabled={query.isFetchingNextPage} onClick={()=>query.fetchNextPage()}>{t("resources.more")}</Button>}</>:
 <Carousel opts={{align:"start"}}><CarouselContent>{cards.map(card=><CarouselItem key={card.key} className="basis-[86%] sm:basis-1/2 lg:basis-1/3">{card}</CarouselItem>)}</CarouselContent><CarouselPrevious className="left-1"/><CarouselNext className="right-1"/></Carousel>}
 </section>;
}
