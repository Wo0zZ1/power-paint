import type { Metadata } from "next";

import {DashboardPage,type DashboardSearchParams} from "@/app/dashboard/DashboardPage";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your dashboard with your boards, notebooks and workspaces",
};

export default function Page({searchParams}:{searchParams:DashboardSearchParams}){
  return <DashboardPage view="home" searchParams={searchParams}/>;
}
