"use client";
import {ChevronDown,Plus} from "lucide-react";
import {useTranslations} from "next-intl";
import {useState} from "react";

import {useOnlineStatus} from "@/shared/lib/hooks/useOnlineStatus";
import {Button,DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from "@/shared/ui";

import {useGetManageableWorkspacesQuery} from "@/entities/workspace";

import {CreateBoardModal} from "@/features/create-board";
import {CreateNotebookModal} from "@/features/create-notebook";
import {CreateWorkspaceModal} from "@/features/create-workspace";
export function DashboardCreate({workspaceId}:{workspaceId?:string}){
 const t=useTranslations(),online=useOnlineStatus();
 const {data}=useGetManageableWorkspacesQuery();
 const workspace=workspaceId?data?.items.find(x=>x.workspace.id===workspaceId)?.workspace:(data?.items.find(x=>x.workspace.type==="personal")??data?.items[0])?.workspace;
 const [action,setAction]=useState<string>();
 const close=()=>setAction(undefined);
 return <><DropdownMenu><DropdownMenuTrigger asChild><Button><Plus/>{t("create")}<ChevronDown/></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
 {(["board","notebook","workspace"] as const).map(kind=><DropdownMenuItem key={kind} disabled={!online || kind!=="workspace"&&!workspace} onSelect={()=>setAction(kind)}>{t("resources."+kind)}</DropdownMenuItem>)}
 </DropdownMenuContent></DropdownMenu>
 {action==="workspace"&&<CreateWorkspaceModal open onOpenChange={close}/>}
 {workspace&&action==="board"&&<CreateBoardModal workspace={workspace} open onOpenChange={close}/>}
 {workspace&&action==="notebook"&&<CreateNotebookModal workspace={workspace} open onOpenChange={close}/>}</>;
}
