import { boardsSearchQuerySchema } from "@power-paint/contracts";
import {z} from "zod";

import {InvalidResourceCursor,searchResources} from "@/entities/resource/model/searchResources";
const schema=boardsSearchQuerySchema.extend({type:z.enum(["board","notebook"]).optional()});
export async function GET(request:Request){
  const result=schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if(!result.success)return Response.json({message:"Invalid query"},{status:400});
  try{
    const page=await searchResources(result.data,request.headers.get("cookie")??"");
    return Response.json(page,{headers:{"Cache-Control":"private, no-store"}});
  }catch(error){
    if(error instanceof InvalidResourceCursor)return Response.json({message:error.message},{status:400});
    throw error;
  }
}
