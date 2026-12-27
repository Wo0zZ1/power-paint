import { fireEvent, render, screen } from "@testing-library/react";

import {Dashboard} from "./Dashboard";
jest.mock("next-intl",()=>({useTranslations:()=> (key:string)=>key}));
jest.mock("./ResourceSection",()=>({ResourceSection:({section}:{section:string})=><h2>{section}</h2>}));
jest.mock("./DashboardCreate",()=>({DashboardCreate:()=>null}));
jest.mock("./DashboardFilters",()=>({DashboardFilters:({onChange}:{onChange:(value:object)=>void})=><button onClick={()=>onChange({type:"board"})}>Доски</button>}));
test("Главная показывает смешанное недавнее первым и скрывает лишние секции при выборе досок",()=>{
  render(<Dashboard initial={{}} view="home"/>);
  const sections=()=>screen.getAllByRole("heading",{level:2}).map(el=>el.textContent);
  expect(sections()).toEqual(["recent","workspaces","boards","notebooks"]);
  fireEvent.click(screen.getByRole("button",{name:"Доски"}));
  expect(sections()).toEqual(["recent","boards"]);
});
