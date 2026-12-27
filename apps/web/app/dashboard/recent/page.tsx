import {DashboardPage,type DashboardSearchParams} from "@/app/dashboard/DashboardPage";

export default function Page({searchParams}:{searchParams:DashboardSearchParams}){
  return <DashboardPage view="recent" searchParams={searchParams}/>;
}
