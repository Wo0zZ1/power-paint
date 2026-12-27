"use client";
import {useEffect,useState,useCallback,useRef} from "react";

import {filterParams,readFilters,type ResourceFilters} from "@/shared/api/dashboard/resourceQuery";

export function useResourceSearch(initial:ResourceFilters=typeof window==="undefined"?{}:readFilters(new URLSearchParams(window.location.search))){
  const [filters,setFilters]=useState(initial);
  const [input,updateInput]=useState(initial.q??"");
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const apply=useCallback((next:ResourceFilters)=>{
    const url=new URL(window.location.href);
    url.search=filterParams(next).toString();
    if(url.href!==window.location.href)window.history.pushState(null,"",url);
    setFilters(next);
  },[]);
  const setInput=useCallback((value:string)=>{
    updateInput(value);
    clearTimeout(timer.current);
    timer.current=setTimeout(()=>apply({...readFilters(new URLSearchParams(window.location.search)),q:value.trim()||undefined}),500);
  },[apply]);
  useEffect(()=>{
    const restore=()=>{
      clearTimeout(timer.current);
      const next=readFilters(new URLSearchParams(window.location.search));
      setFilters(next);updateInput(next.q??"");
    };
    window.addEventListener("popstate",restore);
    return ()=>{clearTimeout(timer.current);window.removeEventListener("popstate",restore)};
  },[]);
  return {filters,input,setInput,setFilters:apply};
}
