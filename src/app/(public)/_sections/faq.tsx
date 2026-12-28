"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Reveal } from "@/components/motion/reveal";
import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "How does 60-minute delivery work?",
    a: "Our instant delivery service operates within a 5 km radius from our hub locations. Once a merchant creates an order, our system automatically assigns the nearest available rider who picks up the package and delivers it within 60 minutes.",
  },
  {
    q: "Which cities do you currently serve?",
    a: "We are live in 8 major Indian cities: Mumbai, Delhi, Bangalore, Hyderabad, Chennai, Pune, Kolkata, and Ahmedabad, with 25 operational hubs across these cities.",
  },
  {
    q: "What are the pricing details?",
    a: "Pricing is per-shipment with a base fee plus per-km charges. Instant delivery starts at ₹49, same-day at ₹39, next-day at ₹29, and on-demand courier at ₹59. Additional surcharges apply for weight above 500g and COD orders. All prices are subject to 18% GST.",
  },
  {
    q: "Do you support Cash on Delivery (COD)?",
    a: "Yes, COD is available on all service types. A handling fee of 2% of the collected amount applies, with a minimum of ₹10 for instant and same-day, and ₹20 for next-day and on-demand services.",
  },
  {
    q: "Can I integrate with my existing e-commerce platform?",
    a: "Yes, we offer integrations with Shopify and WooCommerce, plus a full REST API and webhook support for custom integrations. Orders, tracking updates, and inventory sync happen automatically.",
  },
  {
    q: "How do I get started as a merchant?",
    a: "Sign up for a merchant account, complete KYC verification, and you can start shipping immediately. Our onboarding team will help you set up integrations and configure your preferences.",
  },
  {
    q: "Is real-time tracking available for all deliveries?",
    a: "Yes, every shipment includes real-time GPS tracking. Both merchants and end customers receive live location updates and status notifications throughout the delivery journey.",
  },
  {
    q: "What is the maximum package weight you accept?",
    a: "Standard shipments support packages up to 10 kg. Weight surcharges apply above 500g increments. For heavier or bulkier items, contact us for custom on-demand courier rates.",
  },
  {
    q: "What happens if same-day delivery is ordered after the cutoff time?",
    a: "The same-day delivery cutoff is 1 PM. Orders placed after the cutoff are automatically scheduled for next-day delivery at the lower next-day rate, unless you choose the on-demand courier option for immediate dispatch.",
  },
];

function FaqItem({
  question,
  answer,
  open,
  onToggle,
}: {
  question: string;
  answer: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      className={`rounded-xl border-b px-4 transition-colors duration-200 ${
        open
          ? "border-primary/20 bg-gradient-to-r from-surface-indigo via-surface-violet to-transparent"
          : "border-border"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between py-5 text-left transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        aria-expanded={open}
      >
        <span className="pr-4 font-medium">{question}</span>
        <ChevronDown
          className={`size-4 shrink-0 transition-transform duration-200 ${open ? "rotate-180 text-primary" : "text-muted-foreground"}`}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <p className="pb-5 text-sm leading-relaxed text-muted-foreground">{answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section id="faq" className="relative py-24 md:py-32">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <h2 className="text-center font-heading text-3xl font-bold tracking-tight sm:text-4xl">
            Frequently Asked Questions
          </h2>
        </Reveal>

        <Reveal delay={0.15}>
          <div className="mt-12">
            {FAQS.map((faq, i) => (
              <FaqItem
                key={i}
                question={faq.q}
                answer={faq.a}
                open={openIndex === i}
                onToggle={() => setOpenIndex(openIndex === i ? null : i)}
              />
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
