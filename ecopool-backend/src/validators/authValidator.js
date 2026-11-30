import { body } from "express-validator";

// ==========================================
// REGISTRATION VALIDATION
// ==========================================

export const registerValidator = [

    // Validate institutional ID
    body("institutionalId")
        .trim()
        .notEmpty()
        .withMessage("Institutional ID is required.")
        .isLength({ min: 5 })
        .withMessage("Invalid institutional ID format."),

    // Validate contact number
    body("contactNumber")
        .trim()
        .notEmpty()
        .withMessage("Contact number is required.")
        .matches(/^[6-9]\d{9}$/)
        .withMessage("Please enter a valid 10-digit Indian mobile number."),

    // Validate password
    body("password")
        .notEmpty()
        .withMessage("Password is required.")
        .isLength({ min: 8 })
        .withMessage("Password must contain at least 8 characters."),

    // Validate confirm password
    body("confirmPassword")
        .notEmpty()
        .withMessage("Please confirm your password.")
        .custom((value, { req }) => {
            if (value !== req.body.password) {
                throw new Error("Passwords do not match.");
            }

            return true;
        }),

    // Validate account type
    body("accountType")
        .notEmpty()
        .withMessage("Account type is required.")
        .isIn(["Student", "Faculty"])
        .withMessage("Account type must be Student or Faculty.")
];


// ==========================================
// LOGIN VALIDATION
// ==========================================

export const loginValidator = [

    body("institutionalId")
        .trim()
        .notEmpty()
        .withMessage("Institutional ID is required.")
        .isLength({ min: 5 })
        .withMessage("Invalid institutional ID format."),

    body("password")
        .notEmpty()
        .withMessage("Password is required.")

];