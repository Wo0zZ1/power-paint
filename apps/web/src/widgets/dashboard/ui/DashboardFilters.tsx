"use client";
import {Search,SlidersHorizontal} from "lucide-react";
import {useTranslations} from "next-intl";
import {useState} from "react";

import type {ResourceFilters} from "@/shared/api/dashboard/resourceQuery";
import {Button,Input,Tabs,TabsList,TabsTrigger,Select,SelectContent,SelectTrigger,SelectItem,SelectValue,Dialog,DialogContent,DialogTitle} from "@/shared/ui";

import {useGetWorkspacesQuery} from "@/entities/workspace";

import type {View} from "../model/sections";
interface Props{filters:ResourceFilters;input:string;onInput:(input:string)=>void;onChange:(filters:ResourceFilters)=>void;view:View}
export function DashboardFilters({filters,input,onInput,onChange,view}:Props){
 const t=useTranslations("resources"),{data}=useGetWorkspacesQuery({limit:100});
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(filters);
 const controls=(value:ResourceFilters,change:(x:ResourceFilters)=>void)=>{
   const sets=[
     {key:"workspaceId",label:"workspace",items:[["all",t("allWorkspaces")],...(data?.items??[]).map(x=>[x.workspace.id,x.workspace.name])]},
     {key:"access",label:"access",items:["all","owned","shared","public"].map(k=>[k,t(k==="all"?"allAccess":k)])},
     {key:"sort",label:"sort",items:["updated","name"].map(k=>[k,t(k)])}
   ] as const;
   return <>
     {(view==="home"||view==="recent")&&<Tabs value={value.type??"all"} onValueChange={type=>change({...value,type:type==="board"||type==="notebook"?type:undefined})}><TabsList aria-label={t("type")}>{["all","board","notebook"].map(k=><TabsTrigger key={k} value={k}>{t(k==="all"?k:k+"s")}</TabsTrigger>)}</TabsList></Tabs>}
     {sets.map(({key,label,items})=><Select key={key} value={value[key]??(key==="sort"?"updated":"all")} onValueChange={v=>change({...value,[key]:v==="all"?undefined:v})}><SelectTrigger aria-label={t(label)} className="w-full sm:w-auto"><SelectValue/></SelectTrigger><SelectContent>{items.map(([v,label])=><SelectItem key={v} value={v}>{label}</SelectItem>)}</SelectContent></Select>)}
   </>;
 };
 return <div className="flex flex-wrap items-center gap-2">
 <div className="relative min-w-36 flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"/><Input aria-label={t("search")} placeholder={t("search")} className="pl-9" value={input} onChange={e=>onInput(e.target.value)}/></div>
 <div className="hidden lg:flex flex-wrap gap-2">{controls(filters,onChange)}</div>
 <Button variant="outline" className="lg:hidden" onClick={()=>{setDraft(filters);setOpen(true)}}><SlidersHorizontal/>{t("filters")}</Button>
 <Dialog open={open} onOpenChange={setOpen}><DialogContent className="w-screen max-w-none sm:max-w-none h-dvh rounded-none flex flex-col"><DialogTitle>{t("filters")}</DialogTitle>{controls(draft,setDraft)}<div className="mt-auto flex justify-between"><Button variant="outline" onClick={()=>setDraft({q:filters.q})}>{t("reset")}</Button><Button onClick={()=>{onChange({...draft,q:filters.q});setOpen(false)}}>{t("apply")}</Button></div></DialogContent></Dialog>
 </div>;
}
