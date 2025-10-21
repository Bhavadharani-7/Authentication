import asyncHandler from "express-async-handler";
import User from "../../models/auth/usermodel.js";
import generateToken from "../../helpers/generateToken.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import Token from "../../models/Token.js";
import crypto from "crypto";
import hashToken from "../../helpers/hashToken.js";
import sendEmail from "../../helpers/sendEmail.js";

export const registerUser = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  //validation
  if (!name || !email || !password) {
    //bad request
    return res.status(400).json({ message: "All fields are required" });
  }
  //check password length
  if (password.length < 6) {
    return res
      .status(400)
      .json({ message: "password must be atleast 6 charecters" });
  }

  //check if user already exists
  const userExists = await User.findOne({ email });
  console.log(userExists);
  if (userExists) {
    return res.status(400).json({ message: "User already exists" });
  }

  //create new user
  const user = await User.create({
    name,
    email,
    password,
  });

  //generate token with user id
  const token = generateToken(user._id);
  console.log(token);
  res.cookie("token", token, {
    path: "/",
    httpOnly: true,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    sameSite: true,
    secure: true,
  });
  if (user) {
    const { _id, name, email, role, photo, bio, isVerified } = user;
    res.status(201).json({
      _id,
      name,
      email,
      role,
      photo,
      bio,
      isVerified,
      token,
    });
  } else {
    res.status(400).json({ message: "invalid user data" });
  }
});

//user login
export const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: "All the fields are required" });
  }

  const userExists = await User.findOne({ email });
  if (!userExists) {
    return res.status(400).json({ message: "User not found" });
  }
  const isMatch = await bcrypt.compare(password, userExists.password);
  if (!isMatch) {
    res.status(400).json({ message: "Invalid credentials" });
  }

  //generate token with user id
  const token = generateToken(userExists._id);

  if (userExists && isMatch) {
    const { _id, name, email, role, photo, bio, isVerified } = userExists;

    //set the token in the cookie
    res.cookie("token", token, {
      path: "/",
      httpOnly: true,
      maxAge: 30 * 24 * 60 * 60 * 1000,
      sameSite: true,
      secure: true,
    });

    //send back the user and token in the response to the client
    res.status(200).json({
      _id,
      name,
      email,
      role,
      photo,
      bio,
      isVerified,
      token,
    });
  } else {
    res.status(400).json({ message: "Invalid email or password" });
  }
});

//logout User
export const logoutUser = asyncHandler(async (req, res) => {
  res.clearCookie("token");
  res.status(200).json({ message: "User logged out" });
});

//getUser
export const getUser = asyncHandler(async (req, res) => {
  //get the user details from the token
  const user = await User.findById(req.user._id).select("-password"); //exclude password for the security purpose
  if (user) {
    res.status(200).json(user);
  } else {
    res.status(404).json({ message: "User not found" });
  }
});

//updateUser
export const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);

  if (user) {
    const { name, bio, photo } = req.body;

    user.name = name || user.name;
    user.bio = bio || user.bio;
    user.photo = photo || user.photo;

    const updated = await user.save();

    res.status(200).json({
      _id: updated._id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      photo: updated.photo,
      bio: updated.bio,
      isVerified: updated.isVerified,
    });
  } else {
    res.status(404).json({ message: "User not found" });
  }
});

//login status
export const userLoginStatus = asyncHandler(async (req, res) => {
  const token = req.cookies.token;
  if (!token) {
    return res.status(401).json({ message: "Not logged in" });
  }

  //verify the token
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  if (decoded) {
    res.status(200).json(true);
  } else {
    res.status(401).json(false);
  }
});

//verify email
export const verifyEmail = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);

  //if user exists
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  //check if user is already verified
  if (user.isVerified) {
    return res.status(400).json({ message: "User already verified" });
  }
  let token = await Token.findOne({ userId: user._id });

  //if token exists, delete it
  if (token) {
    await token.deleteOne();
  }
  //create a verification token using the user id --> crypto
  const verifycationToken = crypto.randomBytes(64).toString("hex") + user._id;

  //hash the verification token
  const hashedToken = hashToken(verifycationToken);
  await new Token({
    userId: user._id,
    verificationToken: hashedToken,
    createdAt: Date.now(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000, //1 day
  }).save();

  //verification link
  const verificationLink = `${process.env.CLIENT_URL}/verify-email/${verifycationToken}`;

  //send email
  const subject = "Email Verification - Authkit";
  const send_to = user.email;
  const reply_to = "noreply@gmail.com";
  const template = "emailVerification";
  const send_from = process.env.USER_EMAIL;
  const name = user.name;
  const link = verificationLink;

  try {
    await sendEmail({
      subject,
      send_from,
      send_to,
      reply_to,
      template,
      name,
      link,
    });

    return res.status(200).json({
      message: `Verification email sent to ${user.email}. Please check your inbox.`,
    });
  } catch (error) {
    console.error("Error sending verification email:", error);
    return res
      .status(500)
      .json({ message: "Failed to send verification email" });
  }
});

//verify user with token
export const verifyUser = asyncHandler(async (req, res) => {
  const { verificationToken } = req.params;

  if (!verificationToken) {
    return res.status(400).json({ message: "Invalid verification token" });
  }
  //hash the verificationToekn --> because it was hashed before saving
  const hashedToken = hashToken(verificationToken);

  //find the user with the verificatiotoken
  const userToken = await Token.findOne({
    verificationToken: hashedToken,
    expiresAt: { $gt: Date.now() },
  });

  if (!userToken) {
    return res
      .status(400)
      .json({ message: "Invalid or expired verification token" });
  }

  //find the user with the user id in the Token
  const user = await User.findById(userToken.userId);
  if (user.isVerified) {
    return res.status(400).json({ message: "User is already verified" });
  }

  //update the user to verified
  user.isVerified = true;
  await user.save();
  res.status(200).json({ message: "User verified successfully" });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: "Email is required" });
  }

  //check if user exists
  const user = await User.findOne({ email });
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  let token = await Token.findOne({ userId: user._id });
  if (token) {
    await token.deleteOne();
  }
  //create a reset token using the user id --> expire in 1 hour
  const passwordResetToken = crypto.randomBytes(64).toString("hex") + user._id;

  //hash the reset token
  const hashedToken = hashToken(passwordResetToken);
  await new Token({
    userId: user._id,
    passwordResetToken: hashedToken,
    createdAt: Date.now(),
    expiresAt: Date.now() + 60 * 60 * 1000, //1 hour
  }).save();

  //reset link
  const resetLink = `${process.env.CLIENT_URL}/reset-password/${passwordResetToken}`;

  //send email
  const subject = "Password Reset - Authkit";
  const send_to = user.email;
  const reply_to = "noreply@gmail.com";
  const template = "forgotPassword";
  const send_from = process.env.USER_EMAIL;
  const name = user.name;
  const link = resetLink;

  try {
    await sendEmail({
      subject,
      send_from,
      send_to,
      reply_to,
      template,
      name,
      link,
    });

    return res.status(200).json({
      message: `Password reset email sent to ${user.email}. Please check your inbox.`,
    });
  } catch (error) {
    console.error("Error sending password reset email:", error);
    return res.status(500).json({ message: "Email could not be sent" });
  }
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { resetPasswordToken } = req.params;
  const { password } = req.body;

  //hash the resetPasswordToken
  const hashedToken = hashToken(resetPasswordToken);

  //check if token exists and is valid
  const userToken = await Token.findOne({
    passwordResetToken: hashedToken,
    expiresAt: { $gt: Date.now() },
  });
  if (!userToken) {
    return res
      .status(400)
      .json({ message: "Invalid or expired password reset token" });
  }
  //find the user with the user id in the Token
  const user = await User.findById(userToken.userId);

  //update the user password
  user.password = password;
  await user.save();
  res.status(200).json({ message: "Password reset successfully" });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: "All fields are required" });
  }

  //find user by id
  const user = await User.findById(req.user._id);

  //compare current password with hashed password in the database
  const isMatch = await bcrypt.compare(currentPassword, user.password);

  if (!isMatch) {
    return res.status(400).json({ message: "Invalid password " });
  }

  //update the password
  if (isMatch) {
    user.password = newPassword;
    await user.save();
    return res.status(200).json({ message: "Password changed successfully" });
  } else {
    return res.status(400).json({ message: "Password could not be changed" });
  }
});
