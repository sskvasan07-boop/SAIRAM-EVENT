import { NextRequest, NextResponse } from "next/server";
import { jsPDF } from "jspdf";
import nodemailer from "nodemailer";
import type { SendVisitPdfPayload } from "@/lib/types";

export const runtime = "nodejs";

function generateVisitPdfBuffer(data: SendVisitPdfPayload): Buffer {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const clinicName =
    data.clinicName ||
    process.env.NEXT_PUBLIC_CLINIC_NAME ||
    "Government District General Hospital";

  // Header band
  doc.setFillColor(13, 148, 136); // Teal-600
  doc.rect(0, 0, 595, 92, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("MediPulse Queue", 40, 38);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(clinicName, 40, 58);
  doc.text("Outpatient Consultation Summary", 40, 74);

  // Token badge on header right
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(445, 22, 110, 48, 8, 8, "F");
  doc.setTextColor(13, 148, 136);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("TOKEN", 500, 39, { align: "center" });
  doc.setFontSize(18);
  doc.text(data.tokenNumber || "T-000", 500, 60, { align: "center" });

  // Patient Details Card
  let y = 122;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Patient Information", 40, y);

  y += 10;
  doc.setDrawColor(226, 232, 240);
  doc.line(40, y, 555, y);

  y += 20;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text(`Name: ${data.patientName || "Patient"}`, 40, y);
  doc.text(`Age: ${data.patientAge ?? "N/A"}`, 310, y);
  y += 18;
  doc.text(`Phone: ${data.patientPhone || "N/A"}`, 40, y);
  doc.text(`Priority: ${(data.priority || "normal").toUpperCase()}`, 310, y);
  y += 18;
  doc.text(`Arrival Time: ${data.arrivalTime || "N/A"}`, 40, y);
  doc.text(`Consultation Time: ${data.consultationTime || "N/A"}`, 310, y);
  y += 18;
  doc.text(`Total Wait Time: ${data.waitMinutes ?? 0} mins`, 40, y);
  doc.text(`Email: ${data.patientEmail || "N/A"}`, 310, y);

  // Symptoms
  y += 30;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Presenting Symptoms", 40, y);
  y += 8;
  doc.line(40, y, 555, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  const symptomLines = doc.splitTextToSize(
    data.symptoms || "Not recorded",
    510
  );
  doc.text(symptomLines, 40, y);
  y += symptomLines.length * 14 + 14;

  // Doctor Notes
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Clinical Notes", 40, y);
  y += 8;
  doc.line(40, y, 555, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  const noteLines = doc.splitTextToSize(
    data.doctorNotes || "Routine consultation completed. No acute distress.",
    510
  );
  doc.text(noteLines, 40, y);
  y += noteLines.length * 14 + 14;

  // Prescription box
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Prescription / Rx", 40, y);
  y += 10;
  const rxText = data.prescription || "No medication prescribed.";
  const rxLines = doc.splitTextToSize(rxText, 488);
  const boxHeight = Math.max(54, rxLines.length * 15 + 24);
  doc.setFillColor(240, 253, 250);
  doc.setDrawColor(153, 246, 228);
  doc.roundedRect(40, y, 515, boxHeight, 6, 6, "FD");
  doc.setTextColor(15, 118, 110);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text(rxLines, 54, y + 20);
  y += boxHeight + 22;

  // Next Visit Summary
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Follow-Up & Next Visit Summary", 40, y);
  y += 8;
  doc.line(40, y, 555, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  const nextLines = doc.splitTextToSize(
    data.nextVisitSummary ||
      "Return to OPD if symptoms persist beyond 5 days or worsen.",
    510
  );
  doc.text(nextLines, 40, y);

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(40, 785, 555, 785);
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "MediPulse Queue — Standalone Government Clinic Queue OS",
    40,
    804
  );
  doc.text("Built by Team Ctrl + Alt + Defeat", 555, 804, {
    align: "right",
  });

  const arrayBuffer = doc.output("arraybuffer");
  return Buffer.from(arrayBuffer);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as SendVisitPdfPayload;

    if (!body?.tokenNumber || !body?.patientName) {
      return NextResponse.json(
        { error: "Missing required visit details (tokenNumber, patientName)." },
        { status: 400 }
      );
    }

    const pdfBuffer = generateVisitPdfBuffer(body);
    const filename = `MediPulse-Visit-${body.tokenNumber}.pdf`;

    const smtpHost = process.env.SMTP_HOST?.trim() ?? "";
    const smtpPort = Number(process.env.SMTP_PORT?.trim() || "587");
    const smtpUser = process.env.SMTP_USER?.trim() ?? "";
    const rawSmtpPass = process.env.SMTP_PASS?.trim() ?? "";
    // Gmail App Passwords are often copied with spaces ("abcd efgh ijkl mnop")
    const smtpPass = smtpHost.toLowerCase().includes("gmail")
      ? rawSmtpPass.replace(/\s+/g, "")
      : rawSmtpPass;
    const smtpFrom =
      process.env.SMTP_FROM?.trim() ||
      `"MediPulse Queue" <${smtpUser || "noreply@medipulse-clinic.gov.in"}>`;

    const missingEnv: string[] = [];
    if (!smtpHost) missingEnv.push("SMTP_HOST");
    if (!smtpUser || smtpUser.includes("your-clinic-email")) {
      missingEnv.push("SMTP_USER");
    }
    if (!smtpPass || smtpPass.includes("your-app-password")) {
      missingEnv.push("SMTP_PASS");
    }

    const hasSmtp = missingEnv.length === 0;
    const recipientEmail = body.patientEmail?.trim() ?? "";

    // Mock mode ONLY when SMTP environment variables are completely absent
    if (!hasSmtp) {
      return NextResponse.json({
        success: true,
        mode: "mock-fallback",
        missingEnv,
        filename,
        pdfSizeBytes: pdfBuffer.length,
        pdfBase64: pdfBuffer.toString("base64"),
        message: `SMTP not configured (missing: ${missingEnv.join(
          ", "
        )}) — PDF generated in memory (mock mode).`,
      });
    }

    if (!recipientEmail) {
      return NextResponse.json({
        success: true,
        mode: "no-recipient",
        filename,
        pdfSizeBytes: pdfBuffer.length,
        pdfBase64: pdfBuffer.toString("base64"),
        message:
          "PDF generated successfully, but no patient email address was provided for this visit.",
      });
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });

    const info = await transporter.sendMail({
      from: smtpFrom,
      to: recipientEmail,
      subject: `MediPulse Visit Summary — Token ${body.tokenNumber}`,
      text: [
        `Hello ${body.patientName},`,
        "",
        `Your consultation for Token ${body.tokenNumber} is complete.`,
        `Please find your official visit summary & prescription attached as a PDF.`,
        "",
        `Next Visit Summary: ${body.nextVisitSummary || "Follow up as advised by your doctor."}`,
        "",
        "— MediPulse Queue (Built by Team Ctrl + Alt + Defeat)",
      ].join("\n"),
      attachments: [
        {
          filename,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    return NextResponse.json({
      success: true,
      mode: "smtp-sent",
      filename,
      recipient: recipientEmail,
      messageId: info.messageId,
      accepted: info.accepted,
      pdfSizeBytes: pdfBuffer.length,
      message: `Visit summary PDF emailed to ${recipientEmail}.`,
    });
  } catch (err) {
    const smtpErr = err as {
      message?: string;
      code?: string;
      command?: string;
      response?: string;
      responseCode?: number;
    };
    const exactError =
      smtpErr?.response ||
      smtpErr?.message ||
      "Failed to generate/send PDF.";
    console.error("PDF Email Route Error:", {
      message: smtpErr?.message,
      code: smtpErr?.code,
      command: smtpErr?.command,
      response: smtpErr?.response,
      responseCode: smtpErr?.responseCode,
    });
    return NextResponse.json(
      {
        success: false,
        mode: "smtp-error",
        error: exactError,
        code: smtpErr?.code ?? null,
        command: smtpErr?.command ?? null,
        responseCode: smtpErr?.responseCode ?? null,
        message: `SMTP delivery failed: ${exactError}${
          smtpErr?.code ? ` (${smtpErr.code})` : ""
        }`,
      },
      { status: 500 }
    );
  }
}
