import {
  CloudUpload,
  CodeXml,
  Infinity,
  ShieldUser,
  SplinePointer,
  UsersRound,
} from "lucide-react";
import * as motion from "motion/react-client";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/shared/ui/tooltip";

interface FeatureTipProps {
  title: string;
  description: string;
  icon: ReactNode;
  delay?: number;
}

function FeatureTip({ title, description, icon, delay = 0 }: FeatureTipProps) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger className="cursor-help" asChild>
          <motion.button
            type="button"
            className="flex w-full flex-col items-center gap-2 rounded-md p-2 text-center text-xs leading-4 text-balance hyphens-auto [overflow-wrap:anywhere] transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:text-sm [&_svg]:size-7 [&_svg]:stroke-[1.6]"
            initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
            whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            viewport={{ once: true }}
            transition={{ delay }}
          >
            {icon}
            <span>{title}</span>
          </motion.button>
        </TooltipTrigger>

        <TooltipContent className="text-center max-w-50">
          <p>{description}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function LandingFeatures() {
  const t = useTranslations("Landing.Features");

  const FEATURES = [
    {
      title: t("infinite_canvas_title"),
      description: t("infinite_canvas_description"),
      icon: <Infinity />,
    },
    {
      title: t("multiplayer_title"),
      description: t("multiplayer_description"),
      icon: <UsersRound />,
    },
    {
      title: t("custom_tools_title"),
      description: t("custom_tools_description"),
      icon: <SplinePointer />,
    },
    {
      title: t("role_system_title"),
      description: t("role_system_description"),
      icon: <ShieldUser />,
    },
    {
      title: t("open_source_title"),
      description: t("open_source_description"),
      icon: <CodeXml />,
    },
    {
      title: t("cloud_storage_title"),
      description: t("cloud_storage_description"),
      icon: <CloudUpload />,
    },
  ];

  return (
    <ul className="mt-8 grid w-full grid-cols-2 min-[360px]:grid-cols-3 gap-x-1 gap-y-3 text-muted-foreground lg:mt-12 lg:grid-cols-6">
      {FEATURES.map((feature, index) => (
        <li key={feature.title}>
          <FeatureTip
            title={feature.title}
            description={feature.description}
            icon={feature.icon}
            delay={0.35 + index * 0.05}
          />
        </li>
      ))}
    </ul>
  );
}
