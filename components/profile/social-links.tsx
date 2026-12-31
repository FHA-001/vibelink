"use client";

import type { ComponentType } from "react";
import { Globe, Mail, MessageCircle, Phone } from "lucide-react";
import { ConnectedProfile, PublicProfile } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { safeHref } from "@/lib/safe-url";
import { sameNumber, telHref, whatsappHref } from "@/lib/phone";
import { GitHubIcon, InstagramIcon, LinkedInIcon, XIcon } from "./brand-icons";

type IconProps = { className?: string };

interface SocialLinksProps {
  profile: ConnectedProfile | PublicProfile;
  className?: string;
  // Icon-only buttons, for the one-screen card
  compact?: boolean;
  // Numbers and email to show. Only pass details the person made public.
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
}

const LINKS: {
  key: "website" | "linkedin" | "twitter" | "github" | "instagram";
  label: string;
  Icon: ComponentType<IconProps>;
}[] = [
  { key: "website", label: "Website", Icon: Globe },
  { key: "linkedin", label: "LinkedIn", Icon: LinkedInIcon },
  { key: "twitter", label: "X (Twitter)", Icon: XIcon },
  { key: "github", label: "GitHub", Icon: GitHubIcon },
  { key: "instagram", label: "Instagram", Icon: InstagramIcon },
];

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Returns a mailto link only for a plain email address
function mailHref(value: string | null | undefined): string | null {
  const email = value?.trim();
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) return null;
  return `mailto:${email}`;
}

const hoverClasses =
  "border border-border bg-background font-medium text-navy-ink transition-[border-color,background-color,transform] duration-200 hover:border-primary/60 hover:bg-primary/10 active:scale-[0.97]";

export function SocialLinks({
  profile,
  className,
  compact = false,
  phone,
  whatsapp,
  email,
}: SocialLinksProps) {
  // Every saved link is checked again here, so an unsafe or broken value is never shown
  const items = LINKS.flatMap(({ key, label, Icon }) => {
    const href = safeHref(profile[key]);
    return href ? [{ key, label, Icon, href }] : [];
  });

  const callHref = telHref(phone);
  const waHref = whatsappHref(whatsapp);
  const emailHref = mailHref(email);
  const same = !!callHref && !!waHref && sameNumber(phone, whatsapp);

  if (items.length === 0 && !callHref && !waHref && !emailHref) {
    return null;
  }

  return (
    <div className={cn("flex flex-col items-center", compact ? "gap-2" : "gap-3", className)}>
      {items.length > 0 && (
        <ul className={cn("flex flex-wrap justify-center", compact ? "gap-2" : "gap-2.5")}>
          {items.map(({ key, label, Icon, href }) => (
            <li key={key}>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                title={label}
                aria-label={`${label} (opens in a new tab)`}
                className={cn(
                  hoverClasses,
                  compact
                    ? "flex size-10 items-center justify-center rounded-xl"
                    : "inline-flex h-11 items-center gap-2 rounded-xl px-3.5 text-sm"
                )}
              >
                <Icon className={cn("text-gold", compact ? "size-5" : "size-4")} />
                {!compact && label}
              </a>
            </li>
          ))}
        </ul>
      )}

      {(callHref || waHref || emailHref) && (
        <ul className="flex flex-wrap justify-center gap-2">
          {callHref && (
            <li>
              <a
                href={callHref}
                aria-label={`Call ${phone}`}
                className={cn(hoverClasses, "inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs")}
              >
                <Phone className="size-4 text-gold" aria-hidden="true" />
                {phone}
              </a>
            </li>
          )}
          {waHref && (
            <li>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`WhatsApp ${whatsapp} (opens in a new tab)`}
                title="WhatsApp"
                className={cn(
                  hoverClasses,
                  "inline-flex h-9 items-center gap-1.5 rounded-xl text-xs",
                  same ? "w-9 justify-center" : "px-3"
                )}
              >
                <MessageCircle className="size-4 text-gold" aria-hidden="true" />
                {!same && whatsapp}
              </a>
            </li>
          )}
          {emailHref && (
            <li>
              <a
                href={emailHref}
                aria-label={`Email ${email}`}
                title="Email"
                className={cn(
                  hoverClasses,
                  "inline-flex h-9 max-w-[16rem] items-center gap-1.5 rounded-xl px-3 text-xs"
                )}
              >
                <Mail className="size-4 shrink-0 text-gold" aria-hidden="true" />
                <span className="truncate">{email}</span>
              </a>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}