import path from "node:path";
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatDate, formatMoney } from "@/lib/format";
import { formatPercent, quoteLineAmounts, quoteTotals, vehicleTitle, type QuoteDocument } from "@/lib/quotes";
import { RAG_COMPANY } from "@/lib/company";

const FONTS = path.join(process.cwd(), "src", "lib", "pdf", "fonts");
const LOGO = path.join(process.cwd(), "public", "brand", "emblem-dark.png");

let registered = false;
function registerFonts() {
  if (registered) return;
  Font.register({
    family: "Inter",
    fonts: [
      { src: path.join(FONTS, "inter-400.woff"), fontWeight: 400 },
      { src: path.join(FONTS, "inter-600.woff"), fontWeight: 600 },
    ],
  });
  Font.register({
    family: "Jakarta",
    fonts: [
      { src: path.join(FONTS, "jakarta-600.woff"), fontWeight: 600 },
      { src: path.join(FONTS, "jakarta-700.woff"), fontWeight: 700 },
    ],
  });
  Font.register({ family: "Mono", src: path.join(FONTS, "mono-500.woff") });
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}

const C = { white: "#FFFFFF", platinum: "#E5E7EB", crimson: "#C62838", slate: "#68717B", charcoal: "#171923", silver: "#CDD1D7", pale: "#F7F8FA", paleRed: "#FBE7E9" };

const s = StyleSheet.create({
  page: { fontFamily: "Inter", fontSize: 8, color: C.charcoal, paddingTop: 27, paddingBottom: 56, paddingHorizontal: 32 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: { flexDirection: "row", alignItems: "center", gap: 7 },
  logo: { width: 42, height: 38, objectFit: "contain" },
  brandText: { fontFamily: "Jakarta", fontWeight: 700, fontSize: 12, color: C.charcoal },
  brandSub: { fontSize: 6.5, letterSpacing: 1.1, marginTop: 2 },
  tagline: { fontSize: 7, fontWeight: 600, textAlign: "right" },
  docTitle: { fontFamily: "Jakarta", fontWeight: 700, fontSize: 21, marginTop: 16 },
  draft: { color: C.crimson, fontFamily: "Jakarta", fontWeight: 700, fontSize: 7, letterSpacing: 1.3, marginTop: 3 },
  number: { fontFamily: "Mono", fontSize: 8, marginTop: 5 },
  infoLine: { flexDirection: "row", gap: 10, marginTop: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: C.crimson },
  label: { fontSize: 7, color: C.charcoal, fontWeight: 600, marginBottom: 3 },
  section: { marginTop: 10 },
  sectionTitle: { fontFamily: "Jakarta", fontWeight: 700, fontSize: 8, marginBottom: 5, textTransform: "uppercase" },
  sectionRule: { height: 0.6, backgroundColor: C.platinum, marginTop: 4, marginBottom: 5 },
  customer: { marginTop: 9 },
  vehiclePanel: { flexDirection: "row", gap: 10, alignItems: "center", marginTop: 4, marginBottom: 2 },
  vehiclePhoto: { width: "43%", height: 78, objectFit: "cover", borderRadius: 4 },
  vehicleDetails: { flex: 1 },
  vehicle: { fontFamily: "Jakarta", fontWeight: 700, fontSize: 11, marginBottom: 5 },
  detailRow: { flexDirection: "row", marginBottom: 2 },
  detailLabel: { width: 66, color: C.slate },
  detailValue: { flex: 1 },
  shippingGrid: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  shippingItem: { flex: 1 },
  tableHead: { flexDirection: "row", backgroundColor: C.pale, borderWidth: 0.6, borderColor: C.platinum, paddingVertical: 5, paddingHorizontal: 6 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderLeftWidth: 0.6, borderRightWidth: 0.6, borderColor: C.platinum, paddingVertical: 4, paddingHorizontal: 6 },
  cellLabel: { flex: 1 },
  cellPrice: { width: 94, textAlign: "right" },
  cellAmount: { width: 94, textAlign: "right" },
  subtotalRow: { flexDirection: "row", backgroundColor: C.pale, paddingVertical: 4, paddingHorizontal: 6 },
  discountRow: { flexDirection: "row", backgroundColor: C.paleRed, paddingVertical: 4, paddingHorizontal: 6 },
  totalRow: { flexDirection: "row", backgroundColor: C.crimson, paddingVertical: 5, paddingHorizontal: 6, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  totalLabel: { flex: 1, fontFamily: "Jakarta", fontWeight: 700, color: C.white, fontSize: 9 },
  totalAmount: { width: 94, textAlign: "right", fontFamily: "Jakarta", fontWeight: 700, color: C.white, fontSize: 9 },
  localBox: { marginTop: 9, padding: 7, borderWidth: 0.6, borderColor: C.silver, borderRadius: 4 },
  boxTitle: { fontFamily: "Jakarta", fontWeight: 700, fontSize: 8, marginBottom: 5 },
  smallRow: { flexDirection: "row", paddingVertical: 2 },
  note: { marginTop: 7, lineHeight: 1.35 },
  terms: { marginTop: 8, padding: 7, borderWidth: 0.6, borderColor: C.platinum, borderRadius: 4, backgroundColor: C.pale },
  termsTitle: { fontFamily: "Jakarta", fontWeight: 700, fontSize: 8, marginBottom: 4 },
  termsRow: { flexDirection: "row", marginBottom: 3 },
  termsLabel: { width: 102, fontWeight: 600 },
  termsValue: { flex: 1 },
  bank: { marginTop: 7, padding: 7, borderWidth: 0.6, borderColor: C.platinum, borderRadius: 4 },
  footer: { position: "absolute", left: 32, right: 32, bottom: 17, borderTopWidth: 1.5, borderTopColor: C.crimson, paddingTop: 6, fontSize: 6.5, color: C.slate },
  strong: { fontWeight: 600 },
  muted: { color: C.slate },
});

const usd = (cents: number) => formatMoney({ cents, currency: "USD" }, { cents: true });

export function QuotationPdf({ doc, draft }: { doc: QuoteDocument; draft?: boolean }) {
  const { quote, lines, local, customer, vehicle, destination, settings, vehicleImage } = doc;
  const issued = quote.sent_at ?? new Date().toISOString();
  const legal = settings.legal_name?.trim() || "Raptors Auto Group";
  const ordered = [...lines].sort((a, b) => (a.kind === "vehicle" ? -1 : b.kind === "vehicle" ? 1 : a.position - b.position));
  const amounts = quoteLineAmounts(ordered);
  const calculatedLines = ordered.map((line, index) => ({ line, amountCents: amounts[index] }));
  const regularLines = calculatedLines.filter(({ line }) => line.kind !== "discount");
  const discounts = calculatedLines.filter(({ line }) => line.kind === "discount");
  const totals = quoteTotals(ordered, local);
  const method = quote.shipping_method === "roro" ? "Roll-On/Roll-Off" : quote.shipping_method === "container" ? "Container" : "To confirm";

  return (
    <Document title={`Quotation ${quote.number ?? "draft"}`} author={legal} creator={legal}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.brand}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
            <Image src={LOGO} style={s.logo} />
            <View>
              <Text style={s.brandText}>RAPTORS</Text>
              <Text style={s.brandSub}>AUTO GROUP</Text>
            </View>
          </View>
          <View>
            <Text style={s.tagline}>Excellence in Motion</Text>
          </View>
        </View>
        <Text style={s.docTitle}>QUOTATION</Text>
        <View style={s.infoLine}>
          <Text style={s.number}>Ref: {quote.number ?? `Q-DRAFT-${quote.revision}`}</Text>
          <Text style={s.number}>Date: {formatDate(issued)}</Text>
          <Text style={s.number}>Valid Until: {formatDate(quote.valid_until)}</Text>
        </View>
        {draft && <Text style={s.draft}>PREVIEW · NOT SENT</Text>}

        <View style={[s.section, s.customer]}>
          <Text style={s.sectionTitle}>Customer Details</Text>
          <View style={s.sectionRule} />
          <Text style={s.strong}>{customer.name}</Text>
          <Text style={s.muted}>{customer.email}</Text>
          {customer.whatsapp && <Text style={s.muted}>{customer.whatsapp}</Text>}
          {customer.country && <Text style={s.muted}>{customer.country}</Text>}
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Vehicle Details</Text>
          <View style={s.sectionRule} />
          <View style={s.vehiclePanel}>
            {vehicleImage ? (
              // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt
              <Image src={vehicleImage} style={s.vehiclePhoto} />
            ) : null}
            <View style={s.vehicleDetails}>
              <Text style={s.vehicle}>{vehicleTitle(vehicle)}</Text>
              <View style={s.detailRow}><Text style={s.detailLabel}>Year:</Text><Text style={s.detailValue}>{vehicle.year}</Text></View>
              <View style={s.detailRow}><Text style={s.detailLabel}>Trim:</Text><Text style={s.detailValue}>{vehicle.trim || "Not specified"}</Text></View>
              {vehicle.exterior && <View style={s.detailRow}><Text style={s.detailLabel}>Exterior:</Text><Text style={s.detailValue}>{vehicle.exterior}</Text></View>}
              <View style={s.detailRow}><Text style={s.detailLabel}>Reference:</Text><Text style={s.detailValue}>{vehicle.stock_number}</Text></View>
              <View style={s.detailRow}><Text style={s.detailLabel}>Price:</Text><Text style={s.detailValue}>{usd(vehicle.price_cents)}</Text></View>
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Shipping Details</Text>
          <View style={s.sectionRule} />
          <View style={s.shippingGrid}>
            <View style={s.shippingItem}><Text style={s.label}>Country</Text><Text>{destination?.country ?? "To confirm"}</Text></View>
            <View style={s.shippingItem}><Text style={s.label}>Port</Text><Text>{destination?.port ?? "To confirm"}</Text></View>
            <View style={s.shippingItem}><Text style={s.label}>Method</Text><Text>{method}</Text></View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Cost Breakdown</Text>
          <View style={s.tableHead} wrap={false}>
            <Text style={[s.cellLabel, s.label, { marginBottom: 0 }]}>Description</Text>
            <Text style={[s.cellPrice, s.label, { marginBottom: 0 }]}>Price (USD)</Text>
            <Text style={[s.cellAmount, s.label, { marginBottom: 0 }]}>Total (USD)</Text>
          </View>
          {regularLines.map(({ line, amountCents }) => (
            <View key={line.id} style={s.row} wrap={false}>
              <Text style={s.cellLabel}>
                {line.kind === "vehicle"
                  ? "Vehicle Price"
                  : line.label}
              </Text>
              <Text style={s.cellPrice}>
                {line.kind === "discount"
                  ? line.discount_percent_basis_points !== null ? formatPercent(line.discount_percent_basis_points) : ""
                  : usd(line.unit_price_cents)}
              </Text>
              <Text style={s.cellAmount}>{usd(amountCents)}</Text>
            </View>
          ))}
          <View style={s.subtotalRow} wrap={false}>
            <Text style={[s.cellLabel, s.strong]}>Subtotal</Text>
            <Text style={s.cellPrice} />
            <Text style={[s.cellAmount, s.strong]}>{usd(totals.subtotalCents)}</Text>
          </View>
          {discounts.map(({ line, amountCents }) => (
            <View key={line.id} style={s.discountRow} wrap={false}>
              <Text style={s.cellLabel}>
                {line.label}
              </Text>
              <Text style={s.cellPrice}>
                {line.discount_percent_basis_points === null
                  ? usd(line.unit_price_cents)
                  : formatPercent(line.discount_percent_basis_points)}
              </Text>
              <Text style={s.cellAmount}>−{usd(amountCents)}</Text>
            </View>
          ))}
          <View style={s.totalRow} wrap={false}>
            <Text style={s.totalLabel}>Total Payable</Text>
            <Text style={s.cellPrice} />
            <Text style={s.totalAmount}>{usd(totals.totalCents)}</Text>
          </View>
        </View>

        {local.length > 0 && (
          <View style={s.localBox}>
            <Text style={s.boxTitle}>Charges in your country (estimated, paid locally, not included above)</Text>
            {local.map((c) => (
              <View key={c.id} style={s.smallRow} wrap={false}>
                <Text style={s.cellLabel}>
                  {c.label}
                  {c.note ? <Text style={s.muted}> · {c.note}</Text> : null}
                </Text>
                <Text style={s.cellAmount}>{c.estimate_cents === null ? "To confirm locally" : `about ${usd(c.estimate_cents)}`}</Text>
              </View>
            ))}
            <Text style={[s.muted, { marginTop: 5 }]}>
              Estimates only. Your country&apos;s customs authority sets the final requirements and amounts. Raptors does not calculate import duty.
            </Text>
          </View>
        )}

        {quote.customer_note && <Text style={s.note}><Text style={s.strong}>Customer note: </Text>{quote.customer_note}</Text>}

        <View style={s.terms}>
          <Text style={s.termsTitle}>Payment &amp; Terms</Text>
          <View style={s.termsRow}><Text style={s.termsLabel}>Payment Terms:</Text><Text style={s.termsValue}>International bank transfer or Zelle</Text></View>
          <View style={s.termsRow}><Text style={s.termsLabel}>Quotation Validity:</Text><Text style={s.termsValue}>Until {formatDate(quote.valid_until)}</Text></View>
          <View style={s.termsRow}><Text style={s.termsLabel}>Special Terms:</Text><Text style={s.termsValue}>{quote.not_included}</Text></View>
          <Text style={[s.muted, { marginTop: 2 }]}>
            Prices in USD. To accept, reply to the email this quotation came with or contact your Raptors representative. An expired quotation cannot become an invoice.
          </Text>
        </View>

        <View style={s.bank}>
          <Text style={s.boxTitle}>Bank transfer instructions</Text>
          <Text>Account name: {RAG_COMPANY.bank.accountName}</Text>
          <Text>Bank: {RAG_COMPANY.bank.name}</Text>
          <Text>Account number: {RAG_COMPANY.bank.accountNumber}</Text>
          <Text>Routing number: {RAG_COMPANY.bank.routingNumber}</Text>
          <Text>SWIFT code: {RAG_COMPANY.bank.swiftCode}</Text>
          <Text>Bank address: {RAG_COMPANY.bank.address}</Text>
          <Text>Zelle: {RAG_COMPANY.zelleEmail}</Text>
        </View>

        <Text style={s.footer} fixed>
          <Text style={s.strong}>{RAG_COMPANY.legalName}</Text>
          {settings.licence ? `  ·  Dealer licence ${settings.licence}` : ""}
          {`  ·  ${RAG_COMPANY.phoneDisplay}  ·  ${RAG_COMPANY.publicEmail}`}
          {`  ·  ${RAG_COMPANY.businessAddress.replace(/\n/g, ", ")}`}
          {settings.city ? `  ·  ${settings.city}` : ""}
        </Text>
      </Page>
    </Document>
  );
}

export async function renderQuotationPdf(doc: QuoteDocument, opts: { draft?: boolean } = {}): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<QuotationPdf doc={doc} draft={opts.draft} />);
}
