import Layout, { PageHeader } from "../components/Layout.jsx";
import TiltCard from "../components/TiltCard.jsx";
import { SiteNav } from "../components/NavFab.jsx";
import { useAuth } from "../lib/auth.jsx";

// Each entry belongs to one business: the restaurant (no "business" set),
// Web Design & MultiMedia ("web"), or both ("both", e.g. themes). Each login
// sees only its own business's updates.
export const UPDATES = [
  {
    icon: "fa-up-right-and-down-left-from-center",
    title: "Print ES + EN fills the page",
    date: "2026-12-24",
    body: "Print ES + EN now makes the invoice as big as the sheet allows: a slimmer Christmas band on top, thin red edges, and the invoice laid out to the full width of the paper, so the words are bigger and easier to read.",
  },
  {
    icon: "fa-print",
    title: "Printing works in the Home Screen app",
    date: "2026-12-23",
    body: "Print and Print ES + EN no longer get stuck on \"Preparando la factura para imprimir…\" when you use the app from your Home Screen. When the invoice is ready, tap Print, then Print in the menu that opens (turn on Double-sided for ES + EN). In Safari it still opens the PDF right away.",
  },
  {
    icon: "fa-language",
    title: "Print ES + EN: Spanish front, English back",
    date: "2026-12-22",
    body: "The invoice has a new Print ES + EN button: page 1 is the invoice in Spanish and page 2 in English, each fitted on one page. In the print screen turn on Double-sided, and you get one sheet with Spanish on the front and English on the back.",
  },
  {
    icon: "fa-credit-card",
    title: "Debit or credit for Tap to Pay and Event Sales QR",
    date: "2026-12-22",
    body: "Tap to Pay (Pay with Card) and QR pay in Event Sales now ask Debit card (no fee) or Credit card (with the fee) first. Credit copies the price with the fee for the Stripe app, or puts it in the QR, and records the fee. A credit QR paid with a debit card gets the fee back by itself.",
  },
  {
    icon: "fa-qrcode",
    title: "Charge Amount QR: debit or credit",
    date: "2026-12-22",
    body: "In Pay with Card → Charge Amount → QR pay, first tap Debit card (no fee) or Credit card (with the card fee). The QR then charges that price, so a $200 credit card sale shows $206.00. If a customer picks credit but pays with a debit card, the fee is given back by itself.",
  },
  {
    icon: "fa-qrcode",
    title: "Pay Invoice QR opens the pay link",
    date: "2026-12-22",
    body: "In Pay with Card → Pay Invoice, QR pay now shows the invoice's pay link as a QR code. The customer scans it and pays on their phone: credit cards add the card fee, debit doesn't, and they can pick the deposit or the full balance. Your screen shows Payment successful by itself (or tap Check if paid). Charge Amount and Event Sales keep the quick QR.",
  },
  {
    icon: "fa-mobile-screen-button",
    title: "Tap to Pay opens the Stripe app",
    date: "2026-12-22",
    body: "On iPhone, Open the Stripe app now opens the real Stripe app through a Shortcut called \"Open Stripe\". Make it once in the Shortcuts app (the steps are under the button on Pay with Card → Tap to Pay).",
  },
  {
    icon: "fa-expand",
    title: "Pay with Card shows just the payment",
    date: "2026-12-22",
    body: "Pay with Card is now only the payment: the list of recent card payments is hidden. Tap Recent card payments at the bottom when you want to see, edit or delete one. The payment box is also wider on iPads and computers.",
  },
  {
    icon: "fa-qrcode",
    title: "Pay with Card: QR pay and Tap to Pay",
    date: "2026-12-21",
    body: "Pay with Card now has three ways to pay: Card (typed in), QR pay (the customer scans the code and pays on their own phone with Apple Pay, Google Pay or a card, and it records by itself), and Tap to Pay (opens the Stripe app on your iPhone with the amount copied; once the customer taps, press Customer paid and it comes off the invoice). QR pay and Tap to Pay don't add the credit card fee.",
  },
  {
    icon: "fa-comment-sms",
    title: "Text to your phone when a customer pays by card",
    date: "2026-12-21",
    body: "When a customer pays from their pay link (also weekend website orders), you get a text right away: how much, who, which invoice, deposit or full, the card, and the balance left. Turn it on by adding your phone number in Vercel as OWNER_ALERT_PHONES.",
  },
  {
    icon: "fa-utensils",
    title: "\"Hacemos Comida Para Eventos\" on the invoice",
    date: "2026-12-21",
    body: "Under the Christmas message, every invoice now says Hacemos Comida Para Eventos (We Cater Events in English) with a link to BuffetLuciasFiestaMexicana.com that customers can tap.",
  },
  {
    icon: "fa-tree",
    title: "Christmas message on the invoice",
    date: "2026-12-21",
    body: "The bottom of every invoice now has a Christmas message for the customer: \"🎄 ¡Feliz Navidad! Les desea su amiga Lucy. Gracias por su compra, que lo disfruten en familia.\" It switches to English with the EN button, and it prints and saves in the PDF too.",
  },
  {
    icon: "fa-image",
    title: "Bigger logo on the link preview",
    date: "2026-12-21",
    body: "The Christmas picture that shows when you text an invoice or pay link now has a much bigger logo next to the restaurant's name.",
  },
  {
    icon: "fa-truck",
    title: "Delivery fee",
    date: "2026-12-21",
    body: "The order form has a new Delivery fee box (optional). Type the food cost in Cost and the fee in Delivery fee: the order's total includes the fee, so the balance, deposit, pay link and Zelle QR all count it. The invoice shows Subtotal, Cargo por entrega (Delivery fee) and Total. Add a \"DeliveryFee\" column to the Orders tab in the sheet.",
  },
  {
    icon: "fa-credit-card",
    title: "Card payments labeled on the invoice",
    date: "2026-12-21",
    body: "When the rest of an order is paid by card (from the pay link or Pay with Card), the invoice now says so by itself: Saldo restante · Tarjeta de crédito, with the card and the date. A first card payment that isn't the whole amount shows as Depósito · Tarjeta, and one card payment for everything shows as Pago total · Tarjeta.",
  },
  {
    icon: "fa-image",
    title: "Christmas link previews, no theme button on the invoice",
    date: "2026-12-21",
    body: "When you text an invoice link or a pay link, the preview in Messages is now a big Christmas picture: the red night with the moon, Santa's sleigh, the snowy town with Santa's truck, and a card with your logo and name. The theme button (top right) is gone from the invoice and the customer's pay page, which keep their Christmas look.",
  },
  {
    icon: "fa-wallet",
    title: "Invoice shows how it's paid",
    date: "2026-12-21",
    body: "The invoice now shows how the order is paid (Efectivo, Zelle or Tarjeta) down in the totals: on the Depósito line (Depósito · Zelle), or above the balance before anything is paid. Once a payment comes in, the balance reads Saldo restante (Remaining balance). It prints and saves with the invoice too.",
  },
  {
    icon: "fa-calendar-plus",
    title: "Weekend orders have their own form",
    date: "2026-12-18",
    body: "Weekend orders now have their own Weekend order form, separate from the customer order form. Make order & invoice on the Weekend orders page opens it filled in, and the Weekend order form button starts one for a weekend order taken by phone. Pick Saturday or Sunday, pick-up or delivery, and tap + on each dish. When the dishes have prices, it adds up the total for you. Weekend orders still get an invoice and pay link, but they're listed under the weekend form instead of under Recent orders, and Search can show only customer orders or only weekend orders.",
  },
  {
    icon: "fa-credit-card",
    title: "Weekend card orders get their own pay link",
    date: "2026-12-17",
    body: "When a customer picks card on the website's weekend page, they type their phone and tap Get my payment link. Their order becomes an order here by itself (taken by Website), with each dish and its price, and they get their own invoice with a Pay by card button. Invoices now show each line's price when the lines have one. This starts once the weekend prices are set; until then they're told you'll send the link.",
  },
  {
    icon: "fa-calendar-week",
    title: "Weekend orders from the website",
    date: "2026-12-17",
    body: "A new Weekend orders page shows the Saturday and Sunday orders customers send from the website. Tap Make order & invoice: the order form opens filled in, add the phone and price, and submit. Then the weekend order shows its order number, with buttons to view the invoice and take payment. Only the owner's login sees it.",
  },
  {
    icon: "fa-mobile-screen",
    title: "Text the invoice: type a phone number",
    date: "2026-12-15",
    body: "On the customer's pay link and invoice link, Enviar la factura por texto now has a phone box: the customer types their own number (or anyone's) and taps Enviar, and their Messages opens with that number and the invoice link filled in. They just press Send.",
  },
  {
    icon: "fa-comment-sms",
    title: "Customers can text themselves the invoice",
    date: "2026-12-15",
    body: "The customer's pay link and invoice link now have Enviarme la factura por texto (Text me the invoice). It opens the customer's own Messages with the invoice link ready, so they can send it to themselves. Free: nothing goes through your texting account.",
  },
  {
    icon: "fa-piggy-bank",
    title: "Deposits on the pay link",
    date: "2026-12-15",
    body: "The order form has a new Deposit due box: the deposit to ask the customer for (the Deposit box stays as money already received). The invoice shows it as Depósito requerido, and the pay link lets the customer choose Pay the deposit or Pay in full. After a deposit, the same link shows what's left to pay.",
  },
  {
    icon: "fa-snowflake",
    title: "The pay link gets the Christmas look",
    date: "2026-12-15",
    body: "The page your customer opens from the pay link now looks like the invoice: the red Christmas night with the moon, Santa's sleigh, falling snow and the snowy town with Santa's truck, and a light card with the red frame, a red title and a red Pay button.",
  },
  {
    icon: "fa-paper-plane",
    title: "Send the customer a pay link",
    date: "2026-12-15",
    body: "On Pay with Card, open an order and tap Send pay link to the customer. On a phone it opens Messages (or another app) with the link ready; on a computer it's copied. The customer opens it on their own phone, in Spanish with an EN switch, sees what's due and both prices (debit, or credit card with the fee), and pays by card. The payment comes off the order's balance by itself and shows in Card Payments.",
  },
  {
    icon: "fa-credit-card",
    title: "Both prices before paying by card",
    date: "2026-12-15",
    body: "Pay with Card and the Event Sales card checkout now show both prices in dollars before the card is charged: the debit, prepaid or cash price (no fee), and the credit card price broken down: the amount due, plus the Card Processing Fee, equals the credit card total. For a $1,720.00 order: $1,720.00 + $51.60 = $1,771.60.",
  },
  {
    icon: "fa-print",
    title: "Print: red to every edge, on normal paper",
    date: "2026-12-15",
    body: "The Print button now gets the invoice ready as letter-size pages with the Christmas design, red right to the edges, page breaks between lines (never through one). On a computer the print window opens by itself; on iPhone the pages open, then tap Share and Print.",
  },
  {
    icon: "fa-file-pdf",
    title: "Save PDF: the Christmas invoice, red to every edge",
    date: "2026-12-15",
    body: "The invoice has a new Save PDF button. It makes a one-page PDF with the whole invoice on the Christmas background (snow, the moon, Santa's sleigh and the town with Santa's truck), red right to the edges with no white border. Good for texting or emailing to customers. It uses the language showing (ES / EN).",
  },
  {
    icon: "fa-print",
    title: "Printed invoices get the Christmas look",
    date: "2026-12-15",
    body: "Printing an invoice now looks like the invoice link: Christmas red pages with snow, and a band on page 1 with the moon, Santa's sleigh and the snowy town with Santa's truck. Long item lists also flow onto the next page instead of jumping there whole.",
  },
  {
    icon: "fa-truck-pickup",
    title: "Santa's truck has your logo",
    date: "2026-12-15",
    body: "Santa's red truck driving along the bottom of the invoice page now has the Buffet Lucia's logo on its door, right below Santa.",
  },
  {
    icon: "fa-note-sticky",
    title: "Item notes in red",
    date: "2026-12-15",
    body: "In Items, write a note after a slash: \"2x Tacos / no onion\". On the invoice and in Search, the note shows in red italics next to the item. Half trays like \"1/2 tray\" aren't mistaken for a note.",
  },
  {
    icon: "fa-language",
    title: "Invoice in Spanish or English",
    date: "2026-12-15",
    body: "The invoice now has an ES / EN switch above it. It always opens in Spanish; tap EN to show it in English. Everything on it changes: labels, dates, order type, holiday, terms and the texts sign-up. Printing, Save as Image and the customer's link use whichever language is showing.",
  },
  {
    icon: "fa-snowflake",
    title: "Invoice: more snow, and the town comes alive",
    date: "2026-12-15",
    body: "Snow now falls all the way down the page behind the invoice, so it never looks plain when you scroll. At the bottom, the snowy town drifts by from left to right and Santa drives his red truck across, wheels turning.",
  },
  {
    icon: "fa-truck-pickup",
    title: "Invoice: a snowy Christmas town behind the invoice",
    date: "2026-12-15",
    body: "Under the invoice, at the bottom of the page, is now a row of snowy houses with lit windows and Santa driving a red pickup with a Christmas tree. It's only on screen, behind the invoice: the invoice itself, printing and Save as Image are unchanged.",
  },
  {
    icon: "fa-sleigh",
    title: "Invoice: Santa and a red Christmas night",
    date: "2026-12-15",
    body: "Behind the invoice is now a deep red Christmas night: a big moon, rows of pine trees, falling snow and Santa flying across in his sleigh with his reindeer. The invoice itself ends with \"Merry Christmas! Happy New Year\" and two little Santas, which also print and save with the image.",
  },
  {
    icon: "fa-snowflake",
    title: "Invoice: a new snowy Christmas-card look",
    date: "2026-12-14",
    body: "The invoice has a new look: a red frame with a gold line, red titles, a teal table header and a red Balance Due bar, on a night sky with falling snow. Everything on it is the same as before. Printing and Save as Image use the new look too.",
  },
  {
    icon: "fa-user-lock",
    title: "Web Design & MultiMedia is its own account",
    business: "web",
    date: "2026-11-23",
    body: "Web Design & MultiMedia and the restaurant are now fully separate. This login opens only Web Design, and What's New shows only Web Design updates. The restaurant's login no longer shows the Web Design page, its button or its updates.",
  },
  {
    icon: "fa-utensils",
    title: "Orders: half trays in Items",
    date: "2026-12-14",
    body: "In an order's Items, type 1/2x before a dish for a half tray, like 1/2x Arroz. 1 1/2x works too. The invoice Qty column shows 1/2, and the order totals count it as half.",
  },
  {
    icon: "fa-phone-slash",
    title: "Web Design: a tab for no answer + no website",
    business: "web",
    date: "2026-11-21",
    body: "Businesses that didn't answer the phone and have no website now have their own tab, next to Answered + website, so they're easy to find and call back.",
  },
  {
    icon: "fa-wand-magic-sparkles",
    title: "Web Design: an AI website prompt on every business",
    business: "web",
    date: "2026-11-21",
    body: "Each business card has an AI website prompt box. Paste the prompt, tap Save prompt, and later tap Copy to paste it into the AI website builder. Change edits it. It's also in the Add a business form. It's saved in the sheet's AI Prompt column.",
  },
  {
    icon: "fa-folder-tree",
    title: "Web Design: lead lists are tabs now",
    business: "web",
    date: "2026-11-21",
    body: "Answered + website and Deleted are no longer at the bottom of the page. They're tabs next to Leads, each with its count, so one tap opens them instead of scrolling all the way down. Search and business type work in Leads and Answered + website. The phone remembers which tab was open.",
  },
  {
    icon: "fa-palette",
    title: "New developer themes, and a theme menu",
    business: "both",
    date: "2026-11-20",
    body: "The top-right button now opens a menu of every theme instead of switching one at a time. Three new ones under Developer: Terminal (black and neon green, code-style headings), Code Editor (dark slate with purple and pink) and Logo (black with green and red). Each phone remembers its pick.",
  },
  {
    icon: "fa-thumbtack",
    title: "Web Design: your filters stay picked",
    business: "web",
    date: "2026-11-20",
    body: "On the Web Design page, the filter you pick (No website, Didn't answer…), the business type, the Projects filters, and which tab you were on stay the same after a refresh or reopening the app. Each phone remembers its own.",
  },
  {
    icon: "fa-circle-check",
    title: "Web Design: Answered + has a website get their own box",
    business: "web",
    date: "2026-11-20",
    body: "On the Web Design leads, businesses that answered the phone AND already have a website are kept in their own box under the list, so the main list shows the ones still to work on. Tap the box's title to open or close it; your phone remembers. There's also an Answered + website filter.",
  },
  {
    icon: "fa-code-branch",
    title: "Web Design: your GitHub projects",
    business: "web",
    date: "2026-11-20",
    body: "The Web Design page has a Projects tab next to Leads. It lists every GitHub project, newest first, with a Live site button (when the project has its website set on GitHub) and a Code button. Search them, or show only Live sites or the last 30 days. Archived projects and forks are hidden until you tap that button. With Vercel connected, projects get their live site from Vercel, a Vercel button, and Vercel sites that aren't on GitHub show up too.",
  },
  {
    icon: "fa-trash-can-arrow-up",
    title: "Web Design: delete, Undo and Recently deleted",
    business: "web",
    date: "2026-11-19",
    body: "Each business on the Web Design page has a trash button. Deleted one by mistake? Tap Undo right after, or open Recently deleted at the bottom and tap Restore. It comes back exactly as it was; the row never leaves the Google Sheet.",
  },
  {
    icon: "fa-laptop-code",
    title: "Web Design & MultiMedia leads",
    business: "web",
    date: "2026-11-19",
    body: "A separate login for the Web Design & MultiMedia business. It opens only its own list of businesses (from its own Google Sheet): search, filter by No website or Didn't answer, tap to call or open their Instagram, Google map and website, and add or edit a business. It never sees restaurant orders or sales.",
  },
  {
    icon: "fa-rotate-left",
    title: "Undo a deleted order",
    date: "2026-11-19",
    body: "Deleted an order by mistake? Tap Undo right after, or open Recently deleted under the order list and tap Restore. The order comes back with the same number and everything it had.",
  },
  {
    icon: "fa-gift",
    title: "Holiday orders",
    date: "2026-11-18",
    body: "The order form has a Holiday choice: leave it on Regular order, or pick the holiday (Christmas Eve, Thanksgiving, Día de los Muertos…). Holiday orders get a tag in the order list and on Search, and the invoice says \"Holiday order\".",
  },
  {
    icon: "fa-clock",
    title: "Order date and time fill in by themselves",
    date: "2026-11-18",
    body: "The top of the order form shows the order number, date and time. The date and time are saved automatically when you press Submit Order, so you never type them. On the invoice, the customer's name sits under BILL TO and long names or phones stay on one line.",
  },
  {
    icon: "fa-barcode",
    title: "Scan to pick the right product",
    date: "2026-11-14",
    body: "On a shopping trip, scan a product's barcode: the app finds it on the list and ticks it off, or warns you when it's the wrong one or not on the list. New lists also name themselves with the stores, date and time.",
  },
  {
    icon: "fa-tags",
    title: "Receipts keep catalog prices up to date",
    date: "2026-11-14",
    body: "When a receipt is scanned on a shopping trip, the products on it get the price actually paid in the catalog: missing prices are filled in and changed ones updated, with the old price kept in the note. Each change is listed under the receipt.",
  },
  {
    icon: "fa-paste",
    title: "Paste a texted shopping list",
    date: "2026-11-13",
    body: "Got the list by text? Paste it into a new shopping list and the app splits it by store and matches things to the catalog. Employees can now make their own lists this way, and fix them until the trip is done.",
  },
  {
    icon: "fa-route",
    title: "One list, several stores",
    date: "2026-11-12",
    body: "A shopping list can now cover several stops, like a wholesale club and then a grocery store. Each store gets its own part of the list, receipts are labeled by store, and the receipt totals are added up for you.",
  },
  {
    icon: "fa-store",
    title: "Product catalog",
    date: "2026-11-12",
    body: "Managers keep a catalog of the things you buy all the time at your wholesale stores, grouped by store, with pictures, prices and bin numbers. Tap a picture to see it bigger. Making a shopping list is now tapping products instead of typing, and whoever shops sees each picture and where to find it.",
  },
  {
    icon: "fa-wand-magic-sparkles",
    title: "Receipts read themselves",
    date: "2026-11-12",
    body: "After you scan a receipt on a shopping trip, the app reads it and shows the store, date, every item and the total under the photo, and fills in the receipt total for you.",
  },
  {
    icon: "fa-cart-shopping",
    title: "Shopping lists & receipts",
    date: "2026-11-12",
    body: "Managers write a shopping list and give it to an employee (or anyone). At the store they check things off, mark what was out of stock, scan the receipt and type its total. Managers see every trip, its receipt photos, and what each month cost.",
  },
  {
    icon: "fa-palette",
    title: "Modern blue redesign",
    date: "2026-07-09",
    body: "A cleaner, professional look throughout — a blue/cyan color system, soft shadows, and rounded cards on a light background.",
  },
  {
    icon: "fa-share-nodes",
    title: "Read-only invoice sharing",
    date: "2026-07-08",
    body: "Share a view-only invoice link with a customer straight from the invoice page — they can view, print, or save it, but can't browse other orders or reach the internal tools.",
  },
  {
    icon: "fa-file-invoice-dollar",
    title: "Generate invoice from search",
    date: "2026-07-08",
    body: "Every search result now has a one-click button to jump straight to that order's invoice.",
  },
  {
    icon: "fa-calendar-days",
    title: "Search by name, address, date & month",
    date: "2026-07-08",
    body: "Order search is no longer just phone number — filter by customer name, address, exact date, or a whole month.",
  },
  {
    icon: "fa-cube",
    title: "Full 3D redesign",
    date: "2026-07-07",
    body: "Every page rebuilt with an animated glass/3D look — tilt-on-hover cards, layered depth shadows, and smoother transitions across the order form, search, and invoice.",
  },
  {
    icon: "fa-file-invoice-dollar",
    title: "Downloadable invoices",
    date: "2026-07-07",
    body: "Invoices can now be printed or saved as an image directly from the invoice page.",
  },
  {
    icon: "fa-magnifying-glass",
    title: "Order search by phone",
    date: "2025-08-10",
    body: "Look up any past order instantly by searching a customer's phone number.",
  },
  {
    icon: "fa-receipt",
    title: "Invoice lookup by number",
    date: "2025-08-10",
    body: "Pull up any invoice directly from its receipt number.",
  },
];

export function updatesFor(isWebDesign) {
  return UPDATES.filter((u) => u.business === "both" || (isWebDesign ? u.business === "web" : !u.business));
}

export default function UpdatesPage() {
  const { isWebDesign } = useAuth() || {};
  const updates = updatesFor(Boolean(isWebDesign));
  return (
    <Layout blobs={["bg-brand-pink w-72 h-72 -top-10 -right-10 animate-float-slow", "bg-brand-cactus w-64 h-64 bottom-0 -left-16 animate-float"]}>
      <PageHeader
        marginBottom="mb-8"
        title={
          <>
            <i className="fa-solid fa-wand-magic-sparkles"></i> What's New
          </>
        }
        subtitle={isWebDesign ? "Web Design & MultiMedia Updates" : "POS-Invoice-Manager Updates"}
      />

      <SiteNav className="mb-8" />

      <div className="w-full max-w-2xl flex flex-col gap-4">
        {updates.map((update, i) => (
          <TiltCard key={update.title + update.date} maxDeg={3} className="glass-card p-6 stagger-in" delayMs={i * 70}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-brand-navy font-semibold">
                <i className={`fa-solid ${update.icon}`}></i> {update.title}
              </span>
              <span className="text-xs text-brand-muted/85">{update.date}</span>
            </div>
            <p className="text-sm text-brand-muted/90">{update.body}</p>
          </TiltCard>
        ))}
      </div>
    </Layout>
  );
}
