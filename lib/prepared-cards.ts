import { createClient } from "@/lib/supabase";
import type { CardDesign } from "@/lib/card-design";

export type PreparedCardStatus = "prepared" | "claimed" | "released";

export type PreparedCard = {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  note: string | null;
  status: PreparedCardStatus;
  claimedBy: string | null;
  claimedUsername: string | null;
  createdAt: string;
};

export type PreparedCardDetail = PreparedCard & {
  design: Record<string, unknown>;
};

// Stores the design with the same snake_case keys as public.card_designs,
// so claim_prepared_card() can copy it straight across.
export function cardDesignToJson(design: CardDesign): Record<string, unknown> {
  const premium = design.tier === "premium";
  const logo = premium ? design.logoData : null;
  return {
    tier: design.tier,
    layout: design.layout,
    font: design.font,
    bg_color: design.bgColor,
    accent_color: design.accent,
    display_name: design.displayName,
    title: design.title,
    company: design.company,
    show_company: design.showCompany,
    logo_data: logo,
    logo_x: Number(design.logoX.toFixed(4)),
    logo_y: Number(design.logoY.toFixed(4)),
    logo_scale: Number(design.logoScale.toFixed(4)),
    front_logo_show: design.frontLogoShow,
    back_logo_show: logo !== null && design.backLogoShow,
    back_logo_x: Number(design.backLogoX.toFixed(4)),
    back_logo_y: Number(design.backLogoY.toFixed(4)),
    back_logo_scale: Number(design.backLogoScale.toFixed(4)),
    text_scale: Number(design.textScale.toFixed(2)),
    name_color: design.nameColor,
    title_color: design.titleColor,
    company_color: design.companyColor,
  };
}

// Called once the person has saved their profile. Copies a matching
// prepared card design into their account, if there is one.
export async function claimPreparedCard(): Promise<{ claimed: boolean }> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("claim_prepared_card");
    if (error) {
      console.error("Error claiming prepared card:", error);
      return { claimed: false };
    }
    return { claimed: !!data && typeof data === "object" && (data as { claimed?: boolean }).claimed === true };
  } catch (error) {
    console.error("Error claiming prepared card:", error);
    return { claimed: false };
  }
}
