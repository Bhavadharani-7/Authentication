import nodemailer from "nodemailer";
import path from "path";
import dotenv from "dotenv";
import hbs from "nodemailer-express-handlebars";
import { fileURLToPath } from "node:url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const sendEmail = async ({
  subject,
  send_from,
  send_to,
  reply_to,
  template,
  name,
  link,
}) => {
  const transporter = nodemailer.createTransport({
    service: "Gmail",
    // host: "smtp.office365.com",
    // port: 587,
    secure: false,
    auth: {
      user: process.env.USER_EMAIL,
      pass: process.env.EMAIL_PASS,
    },
    // tls: {
    //   ciphers: "SSLv3",
    // },
  });
  console.log("View path:", path.resolve(__dirname, "../views"));

  const handlebarsOptions = {
    viewEngine: {
      extName: ".handlebars",
      partialsDir: path.resolve(__dirname, "../views"),
      layoutsDir: path.resolve(__dirname, "../views"),
      defaultLayout: false,
    },
    viewPath: path.resolve(__dirname, "../views"),
    extName: ".handlebars",
  };
  transporter.use("compile", hbs(handlebarsOptions));
  const mailOptions = {
    from: send_from,
    to: send_to,
    reply_to: reply_to,
    subject: subject,
    template: template,
    context: {
      name: name,
      link: link,
    },
  };
  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`Email sent: ${info.messageId}`);
    return info;
  } catch (error) {
    console.error("Error sending email:", error);
    throw error;
  }
};

export default sendEmail;
