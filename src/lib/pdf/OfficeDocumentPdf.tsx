import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Letterhead, LetterBody, ProformaSnapshot } from "@/lib/documents/model";
import { letterParagraphs } from "@/lib/documents/model";
import { formatDate, formatMoney } from "@/lib/format";
import { PDF_BRAND, PDF_LOGO, registerPdfFonts } from "@/lib/pdf/register";

const C = PDF_BRAND;

const s = StyleSheet.create({
  page: { fontFamily: "Inter", fontSize: 10, color: C.charcoal, paddingTop: 36, paddingBottom: 64, paddingHorizontal: 40, lineHeight: 1.4 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10, maxWidth: 340 },
  logo: { width: 42, height: 38, objectFit: "contain" },
  brandText: { fontFamily: "Jakarta", fontWeight: 700, fontSize: 12 },
  meta: { fontSize: 8, color: C.slate, textAlign: "right", maxWidth: 180 },
  rule: { marginTop: 12, borderBottomWidth: 2, borderBottomColor: C.crimson },
  kicker: { marginTop: 16, fontSize: 8, color: C.crimson, fontFamily: "Jakarta", fontWeight: 700 },
  title: { fontFamily: "Jakarta", fontWeight: 700, fontSize: 18, marginTop: 4 },
  ref: { fontFamily: "Mono", fontSize: 9, marginTop: 4, color: C.slate },
  block: { marginTop: 14 },
  label: { fontSize: 8, fontFamily: "Jakarta", fontWeight: 700, color: C.slate, marginBottom: 2 },
  subject: { marginTop: 14, fontFamily: "Jakarta", fontWeight: 700, fontSize: 12 },
  paragraph: { marginTop: 8 },
  tableHead: { flexDirection: "row", backgroundColor: C.platinum, paddingVertical: 6, paddingHorizontal: 8, marginTop: 8 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: C.silver, paddingVertical: 5, paddingHorizontal: 8 },
  cell: { flex: 1 },
  amount: { width: 110, textAlign: "right" },
  total: { flexDirection: "row", backgroundColor: C.crimson, paddingVertical: 6, paddingHorizontal: 8 },
  totalText: { flex: 1, color: C.white, fontFamily: "Jakarta", fontWeight: 700 },
  totalAmount: { width: 110, textAlign: "right", color: C.white, fontFamily: "Jakarta", fontWeight: 700 },
  terms: { marginTop: 16, padding: 8, backgroundColor: C.platinum, borderRadius: 3, fontSize: 8, color: C.slate },
  sign: { marginTop: 28 },
  signRule: { marginTop: 28, width: 180, borderBottomWidth: 0.6, borderBottomColor: C.charcoal },
  footer: { position: "absolute", left: 40, right: 40, bottom: 24, borderTopWidth: 1.5, borderTopColor: C.crimson, paddingTop: 6, fontSize: 8, color: C.slate, flexDirection: "row", justifyContent: "space-between" },
});

function Header({ letterhead }: { letterhead: Letterhead }) {
  return (
    <View>
      <View style={s.head}>
        <View style={s.brand}>
          <Image src={PDF_LOGO} style={s.logo} />
          <View>
            <Text style={s.brandText}>{letterhead.legalName}</Text>
            {letterhead.businessAddress.split("\n").map((line, index) => <Text key={`${index}-${line}`} style={{ fontSize: 8, color: C.slate }}>{line}</Text>)}
          </View>
        </View>
        <View style={s.meta}>
          <Text>{letterhead.phone}</Text>
          <Text>{letterhead.email}</Text>
          <Text>{letterhead.website.replace(/^https?:\/\//, "")}</Text>
          {letterhead.licence ? <Text>Licence {letterhead.licence}</Text> : null}
        </View>
      </View>
      <View style={s.rule} />
    </View>
  );
}

function Footer({ letterhead }: { letterhead: Letterhead }) {
  return (
    <View style={s.footer} fixed>
      <Text>{letterhead.legalName} · {letterhead.correspondenceAddress.replace(/\n/g, ", ")}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

export type OfficePdfInput = {
  layout: "letter" | "proforma" | "agreement" | "inspection" | "generic";
  title: string;
  reference: string | null;
  issueDate: string | null;
  draft: boolean;
  letterhead: Letterhead;
  letter?: LetterBody;
  proforma?: ProformaSnapshot;
  bodyText?: string;
  terms?: string | null;
  closing?: string | null;
  signatoryName?: string | null;
  signatoryTitle?: string | null;
};

function money(cents: number) {
  return formatMoney({ cents, currency: "USD" }, { cents: true });
}

export function OfficeDocumentPdf({ doc }: { doc: OfficePdfInput }) {
  const paragraphs = letterParagraphs(doc.layout === "letter" ? doc.letter?.bodyText ?? "" : doc.bodyText ?? "");
  const issued = doc.issueDate ? formatDate(doc.issueDate) : formatDate(new Date().toISOString());
  return (
    <Document title={doc.title} author={doc.letterhead.legalName} creator={doc.letterhead.legalName}>
      <Page size="A4" style={s.page}>
        <Header letterhead={doc.letterhead} />
        <Text style={s.kicker}>{doc.draft ? "Draft" : "Official document"}</Text>
        <Text style={s.title}>{doc.title}</Text>
        <Text style={s.ref}>{doc.reference ?? "Reference assigned when issued"} · {issued}</Text>

        {doc.layout === "letter" && doc.letter ? (
          <View style={s.block}>
            <Text style={s.label}>To</Text>
            <Text>{doc.letter.recipientName}</Text>
            {doc.letter.recipientAddress.split("\n").filter(Boolean).map((line, index) => <Text key={`${index}-${line}`}>{line}</Text>)}
            <Text style={s.subject}>Subject: {doc.letter.subject}</Text>
          </View>
        ) : null}

        {doc.layout === "proforma" && doc.proforma ? (
          <View style={s.block}>
            <Text style={s.label}>Prepared for</Text>
            <Text>{doc.proforma.customerName}</Text>
            <Text style={{ marginTop: 6 }}>{doc.proforma.vehicleTitle}</Text>
            <Text style={s.ref}>Quotation {doc.proforma.quoteNumber ?? doc.proforma.quoteId.slice(0, 8)}</Text>
            {doc.proforma.validUntil ? <Text style={s.ref}>Valid until {formatDate(doc.proforma.validUntil)}</Text> : null}
            <View style={s.tableHead}>
              <Text style={s.cell}>Description</Text>
              <Text style={s.amount}>Amount</Text>
            </View>
            {doc.proforma.lines.map((line, index) => (
              <View key={`${line.label}-${index}`} style={s.row} wrap={false}>
                <Text style={s.cell}>{line.label}</Text>
                <Text style={s.amount}>{money(line.amountCents)}</Text>
              </View>
            ))}
            <View style={s.total} wrap={false}>
              <Text style={s.totalText}>Quotation total</Text>
              <Text style={s.totalAmount}>{money(doc.proforma.totalCents)}</Text>
            </View>
          </View>
        ) : null}

        {paragraphs.map((paragraph, index) => <Text key={index} style={s.paragraph}>{paragraph}</Text>)}

        {doc.terms ? <Text style={s.terms}>{doc.terms}</Text> : null}

        <View style={s.sign} wrap={false}>
          <Text>{doc.closing || (doc.layout === "letter" ? doc.letter?.closing : "") || "Yours sincerely,"}</Text>
          <View style={s.signRule} />
          <Text style={{ marginTop: 4 }}>{doc.signatoryName || doc.letter?.signatoryName || doc.letterhead.legalName}</Text>
          <Text style={{ color: C.slate }}>{doc.signatoryTitle || doc.letter?.signatoryTitle || "Authorised signatory"}</Text>
        </View>
        <Footer letterhead={doc.letterhead} />
      </Page>
    </Document>
  );
}

export async function renderOfficePdf(doc: OfficePdfInput) {
  registerPdfFonts();
  return renderToBuffer(<OfficeDocumentPdf doc={doc} />);
}
