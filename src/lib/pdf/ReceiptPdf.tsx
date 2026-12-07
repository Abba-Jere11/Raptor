import path from "node:path";
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatDate, formatMoney } from "@/lib/format";
import type { ReceiptDocument } from "@/lib/order-document";
import { vehicleTitle } from "@/lib/quotes";
import { RAG_COMPANY } from "@/lib/company";

const FONTS = path.join(process.cwd(), "src", "lib", "pdf", "fonts");
const LOGO = path.join(process.cwd(), "public", "brand", "lockup-light.png");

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

const C = { platinum: "#E9EAEC", crimson: "#C62838", slate: "#68717B", charcoal: "#24272B", silver: "#B7BCC2" };

const s = StyleSheet.create({
  page: { fontFamily: "Inter", fontSize: 9.5, color: C.charcoal, paddingTop: 40, paddingBottom: 64, paddingHorizontal: 44 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  logo: { width: 145, height: 96, objectFit: "contain" },
  docTitle: { fontFamily: "Jakarta", fontWeight: 700, fontSize: 20, letterSpacing: 3, textAlign: "right" },
  number: { fontFamily: "Mono", fontSize: 10, textAlign: "right", marginTop: 4 },
  rule: { height: 2, backgroundColor: C.crimson, marginTop: 16, marginBottom: 18 },
  label: { fontSize: 7.5, letterSpacing: 1.5, color: C.slate, fontWeight: 600, marginBottom: 3 },
  strong: { fontWeight: 600 },
  vehicle: { fontFamily: "Jakarta", fontWeight: 600, fontSize: 12.5, marginBottom: 2 },
  muted: { color: C.slate },
  vehiclePhoto: { width: "100%", height: 140, objectFit: "cover", borderRadius: 6, marginTop: 12, marginBottom: 8 },
  box: { marginTop: 18, padding: 12, borderWidth: 0.75, borderColor: C.silver, borderRadius: 6 },
  row: { flexDirection: "row", paddingVertical: 5 },
  cellLabel: { flex: 1 },
  cellAmount: { width: 140, textAlign: "right" },
  totalRow: { flexDirection: "row", paddingVertical: 9, borderTopWidth: 1.5, borderTopColor: C.charcoal, marginTop: 8 },
  totalLabel: { flex: 1, fontFamily: "Jakarta", fontWeight: 700, fontSize: 11 },
  totalAmount: { width: 140, textAlign: "right", fontFamily: "Jakarta", fontWeight: 700, fontSize: 11 },
  note: { marginTop: 14, lineHeight: 1.45 },
  footer: { position: "absolute", left: 44, right: 44, bottom: 28, borderTopWidth: 0.5, borderTopColor: C.platinum, paddingTop: 8, fontSize: 7.5, color: C.slate },
});

const usd = (cents: number) => formatMoney({ cents, currency: "USD" }, { cents: cents % 100 !== 0 });

export function ReceiptPdf({ doc }: { doc: ReceiptDocument }) {
  const { receipt, order, invoice, payment, customer, vehicle, settings, vehicleImage } = doc;
  const legal = settings.legal_name?.trim() || "Raptors Auto Group";

  return (
    <Document title={`Receipt ${receipt.number ?? ""}`} author={legal} creator={legal}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
          <Image src={LOGO} style={s.logo} />
          <View>
            <Text style={s.docTitle}>RECEIPT</Text>
            <Text style={s.number}>{receipt.number ?? "REC"}</Text>
            {order.payment_ref && <Text style={s.number}>{order.payment_ref}</Text>}
          </View>
        </View>
        <View style={s.rule} />

        <Text style={s.label}>RECEIVED FROM</Text>
        <Text style={s.strong}>{customer.name}</Text>
        <Text style={s.muted}>{customer.email}</Text>

        {vehicleImage ? (
          // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt
          <Image src={vehicleImage} style={s.vehiclePhoto} />
        ) : null}
        <Text style={[s.vehicle, { marginTop: vehicleImage ? 0 : 16 }]}>{vehicleTitle(vehicle)}</Text>
        <Text style={s.muted}>
          Order {order.reference} · Stock {vehicle.stock_number}
          {invoice?.number ? ` · Invoice ${invoice.number}` : ""}
        </Text>

        <View style={s.box}>
          <View style={s.row}>
            <Text style={s.cellLabel}>This payment</Text>
            <Text style={s.cellAmount}>{usd(receipt.amount_cents)}</Text>
          </View>
          {payment && (
            <View style={s.row}>
              <Text style={s.cellLabel}>Payment category</Text>
              <Text style={s.cellAmount}>{payment.kind.replace(/_/g, " ")}</Text>
            </View>
          )}
          <View style={s.row}>
            <Text style={s.cellLabel}>Issued</Text>
            <Text style={s.cellAmount}>{formatDate(receipt.issued_at)}</Text>
          </View>
          <View style={s.totalRow}>
            <Text style={s.totalLabel}>Paid to date</Text>
            <Text style={s.totalAmount}>{usd(receipt.paid_to_date_cents)}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.cellLabel}>Balance outstanding</Text>
            <Text style={s.cellAmount}>{usd(receipt.balance_cents)}</Text>
          </View>
          {receipt.paid_in_full ? <Text style={[s.strong, { marginTop: 8 }]}>Paid in full.</Text> : null}
        </View>

        <View style={s.box} wrap={false}>
          <Text style={s.label}>RAPTORS AUTO GROUP LLC</Text>
          <Text style={s.strong}>Business address</Text>
          <Text>{settings.business_address || RAG_COMPANY.businessAddress}</Text>
          <Text style={[s.strong, { marginTop: 6 }]}>Correspondence address</Text>
          <Text>{settings.correspondence_address || RAG_COMPANY.correspondenceAddress}</Text>
          <Text style={[s.strong, { marginTop: 8 }]}>Zelle</Text>
          <Text>{settings.zelle_email || RAG_COMPANY.zelleEmail}</Text>
        </View>

        <Text style={s.note}>
          This receipt is issued only after the funds were seen in the Raptors bank account or confirmed Zelle account. It cannot be edited. A correction is a
          new, linked entry.
        </Text>

        <Text style={s.footer} fixed>
          {RAG_COMPANY.legalName}
          {settings.licence ? ` · Dealer licence ${settings.licence}` : ""}
          {` · ${RAG_COMPANY.businessAddress.replace(/\n/g, " · ")}`}
          {settings.city ? ` · ${settings.city}` : ""}
        </Text>
      </Page>
    </Document>
  );
}

export async function renderReceiptPdf(doc: ReceiptDocument): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<ReceiptPdf doc={doc} />);
}
