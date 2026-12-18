require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until, Key } = require("selenium-webdriver");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

// Generate PNG images with exact file sizes for boundary testing.

function pngAtSize(source, targetSize) {

    const png = fs.readFileSync(source);
    const end = png.length - 12;

    assert.equal(
        png.toString("ascii", end + 4, end + 8),
        "IEND"
    );

    const length = targetSize - png.length - 12;

    assert.ok(length >= 0);

    const chunk = Buffer.alloc(length + 12);

    chunk.writeUInt32BE(length, 0);
    chunk.write("npAd", 4, "ascii");

    let crc = 0xffffffff;

    for (let i = 4; i < chunk.length - 4; i++) {

        crc ^= chunk[i];

        for (let bit = 0; bit < 8; bit++) {

            crc = (crc >>> 1) ^
                ((crc & 1) ? 0xedb88320 : 0);
        }
    }

    chunk.writeUInt32BE(
        (crc ^ 0xffffffff) >>> 0,
        chunk.length - 4
    );

    return Buffer.concat([
        png.subarray(0, end),
        chunk,
        png.subarray(end)
    ]);
}

describe("EcoPool - User Profile Management UI Testing", function () {

    this.timeout(300000);

    let driver;

    const BASE_URL = (process.env.BASE_URL || "")
        .replace(/\/+$/, "");

    const ID = process.env.REG_STUDENT_ID;
    const PASSWORD = process.env.REG_STUDENT_PASSWORD;

    const fields = {

        fullName: By.name("fullName"),

        email: By.name("email"),

        phone: By.name("phone"),

        department: By.name("department"),

        institutionalId: By.css(
            "input[placeholder='Your institutional ID']"
        ),

        accountType: By.xpath(
            "//div[label[normalize-space()='Account Type']]/input"
        )
    };

    const editable = [
        "fullName",
        "phone",
        "department"
    ];

    const locked = [
        "email",
        "institutionalId",
        "accountType"
    ];

    const profileForm = By.xpath(
        "//form[.//input[@name='fullName']]"
    );

    const profileError = By.xpath(
        "//form[.//input[@name='fullName']]//div[contains(@class,'text-red-700')]"
    );

    const photoInput = By.css(
        "input[type='file'][accept='image/*']"
    );

    const profileImage = By.css(
        "img[alt='Profile']"
    );

    const uploadButton = By.css(
        "button[title='Upload profile photo']"
    );

    const fixtures = path.join(
        __dirname,
        "../fixtures"
    );

    const photo = path.join(
        fixtures,
        "profile-photo-1.png"
    );

    const invalidFile = path.join(
        fixtures,
        "invalid-file.txt"
    );

    const oversizedPhoto = path.join(
        fixtures,
        "oversized-photo.png"
    );

    const currentField = By.id("currentPassword");
    const newField = By.id("newPassword");
    const confirmField = By.id("confirmPassword");

    const button = text => By.xpath(
        `//button[normalize-space()='${text}']`
    );

    // Verify environment configuration.

    before(function () {

        assert.ok(BASE_URL, "BASE_URL is missing");

        assert.ok(
            ID && PASSWORD,
            "Student test credentials are missing"
        );

        console.log("Environment configuration verified");
    });

    // Helper: Locate visible elements.

    async function visible(locator) {

        const element = await driver.wait(
            until.elementLocated(locator),
            20000
        );

        await driver.wait(
            until.elementIsVisible(element),
            10000
        );

        return element;
    }

    // Helper: Scroll and click.

    async function click(locator) {

        const element = await visible(locator);

        await driver.executeScript(
            "arguments[0].scrollIntoView({block:'center'});",
            element
        );

        await driver.wait(
            until.elementIsEnabled(element),
            10000
        );

        await driver.sleep(500);

        await element.click();
    }

    // Helper: Fill input fields.

    async function fill(locator, value) {

    const element = await visible(locator);

    await driver.wait(
        until.elementIsEnabled(element),
        10000
    );

    await driver.executeScript(
        "arguments[0].scrollIntoView({block:'center', inline:'nearest', behavior:'instant'});",
        element
    );

    await driver.sleep(800);

    await element.sendKeys(
        Key.chord(Key.CONTROL, "a"),
        Key.BACK_SPACE
    );

    if (value !== "") {

        await element.sendKeys(value);
    }

    assert.strictEqual(
        await element.getAttribute("value"),
        value,
        "Input field value does not match"
    );
}

    // Helper: Read profile information.

    async function readProfile() {

        const result = {};

        for (const [name, locator] of Object.entries(fields)) {

            result[name] = await (
                await visible(locator)
            ).getAttribute("value");
        }

        return result;
    }

    // Helper: Verify enabled or disabled fields.

    async function checkEnabled(names, expected) {

        for (const name of names) {

            assert.equal(
                await (
                    await visible(fields[name])
                ).isEnabled(),
                expected,
                name
            );
        }
    }

    // Helper: Enable profile editing.

    async function editProfile() {

        await click(button("Edit Profile"));

        await driver.wait(
            until.elementIsEnabled(
                await visible(fields.fullName)
            ),
            10000
        );
    }

    // Helper: Cancel profile editing.

    async function cancelProfile(original) {

        await click(button("Cancel"));

        await visible(button("Edit Profile"));

        assert.deepEqual(
            await readProfile(),
            original
        );

        await checkEnabled(
            Object.keys(fields),
            false
        );
    }

    // Helper: Verify profile validation messages.

    async function verifyProfileError(expected) {

        await driver.wait(async () => {

            const elements = await driver.findElements(
                profileError
            );

            for (const element of elements) {

                if (
                    await element.isDisplayed() &&
                    (await element.getText()).trim() === expected
                ) {

                    return true;
                }
            }

            return false;

        }, 15000, `Expected profile error: ${expected}`);

        console.log("Validation:", expected);
    }

    // Helper: Open profile page.

    async function openProfile() {

        await driver.get(`${BASE_URL}/profile`);

        await visible(fields.fullName);

        await driver.wait(async () => {

            const value = await driver.findElement(
                fields.institutionalId
            ).getAttribute("value");

            return value.trim().toUpperCase() ===
                ID.trim().toUpperCase();

        }, 20000);
    }

    // Launch Chrome and login before each test.

    beforeEach(async function () {

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        await driver.get(`${BASE_URL}/login`);

        await (
            await visible(By.id("institutionalId"))
        ).sendKeys(ID);

        await (
            await visible(By.id("password"))
        ).sendKeys(PASSWORD);

        await click(
            By.css("form button[type='submit']")
        );

        await driver.wait(
            until.urlIs(`${BASE_URL}/student-dashboard`),
            30000
        );

        await openProfile();

        console.log(
            "Student login successful; profile displayed"
        );
    });

    // Close Chrome after each test.

    afterEach(async function () {

        if (driver) {

            try {

                await driver.quit();

            } finally {

                driver = null;
            }
        }
    });

    // ==========================================
    // TC-07: Profile information and read-only fields
    // ==========================================

    it("TC-07: Should display profile information and protect read-only fields",
        async function () {

        await visible(
            By.xpath("//h1[normalize-space()='My Profile']")
        );

        await visible(profileForm);

        const original = await readProfile();

        assert.ok(
            original.fullName.trim().length >= 2
        );

        assert.ok(
            original.email.includes("@")
        );

        assert.ok(
            original.phone === "" ||
            /^[6-9]\d{9}$/.test(original.phone)
        );

        assert.equal(
            original.institutionalId.trim().toUpperCase(),
            ID.trim().toUpperCase()
        );

        assert.equal(
            original.accountType,
            "Student"
        );

        console.log(
            "Existing profile information verified"
        );

        await checkEnabled(
            Object.keys(fields),
            false
        );

        console.log(
            "Default read-only mode verified"
        );

        await editProfile();

        await checkEnabled(editable, true);

        await checkEnabled(locked, false);

        console.log(
            "Email, institutional ID and account type remain read-only"
        );

        await cancelProfile(original);

        await click(
            By.xpath(
                "//main//a[contains(normalize-space(.),'Back to Dashboard')]"
            )
        );

        await driver.wait(
            until.urlIs(`${BASE_URL}/student-dashboard`),
            15000
        );

        console.log(
            "Back to Dashboard navigation verified"
        );

        await driver.sleep(1500);
    });

    // ==========================================
    // TC-08: Profile editing and validation
    // ==========================================

    it("TC-08: Should support profile editing, cancellation and input validation",
        async function () {

        const original = await readProfile();

        await editProfile();

        await checkEnabled(editable, true);

        await visible(button("Save Changes"));

        const draft = {

            fullName: "Ab",

            phone: "9876543210",

            department: "Temporary UI Test Department"
        };

        for (const [name, value] of Object.entries(draft)) {

            await fill(fields[name], value);

            assert.equal(
                await (
                    await visible(fields[name])
                ).getAttribute("value"),
                value
            );
        }

        console.log(
            "Valid draft values entered, including two-character name and ten-digit phone"
        );

        await driver.sleep(1500);

        await cancelProfile(original);

        console.log(
            "Cancel restored original profile information"
        );

        const scenarios = [

            [
                "fullName",
                "",
                "Full name must contain at least 2 characters."
            ],

            [
                "fullName",
                "A",
                "Full name must contain at least 2 characters."
            ],

            [
                "phone",
                "98765",
                "Please enter a valid 10-digit Indian mobile number."
            ],

            [
                "phone",
                "1234567890",
                "Please enter a valid 10-digit Indian mobile number."
            ]
        ];

        for (const [name, value, message] of scenarios) {

            await editProfile();

            await fill(fields[name], value);

            await click(button("Save Changes"));

            await verifyProfileError(message);

            await cancelProfile(original);

            console.log(
                `Rejected ${name}: ${value || "(empty)"}`
            );
        }

        console.log(
            "No valid profile update submitted"
        );

        await driver.sleep(1500);
    });

    // Helper: Retrieve current photo source.

    async function getPhotoSource() {

        const images = await driver.findElements(
            profileImage
        );

        return images.length
            ? await images[0].getAttribute("src")
            : null;
    }

    // Helper: Select photo.

    async function selectPhoto(file) {

        const input = await driver.wait(
            until.elementLocated(photoInput),
            15000
        );

        await input.sendKeys(file);

        console.log(
            "Selected:",
            path.basename(file)
        );
    }

    // Helper: Verify image preview.

    async function verifyPreview() {

        await driver.wait(async () => {

            const source = await getPhotoSource();

            return Boolean(
                source && source.startsWith("blob:")
            );

        }, 10000);

        await driver.wait(async () => {

            return driver.executeScript(`

                const image = document.querySelector(
                    'img[alt="Profile"]'
                );

                return Boolean(
                    image &&
                    image.complete &&
                    image.naturalWidth > 0
                );

            `);

        }, 20000);

        await visible(button("Save Changes"));

        console.log(
            "Image preview displayed and loaded"
        );
    }

    // Helper: Verify original photo remains unchanged.

    async function verifyPhotoUnchanged(original) {

        assert.equal(
            await getPhotoSource(),
            original
        );

        assert.equal(
            await driver.findElement(
                photoInput
            ).getAttribute("value"),
            ""
        );
    }

    // ==========================================
    // TC-09: Profile photo interface
    // ==========================================

    it("TC-09: Should validate profile photo selection, preview, cancellation and size limits",
        async function () {

        for (const file of [
            photo,
            invalidFile,
            oversizedPhoto
        ]) {

            assert.ok(
                fs.existsSync(file),
                `Missing fixture: ${file}`
            );
        }

        const limit = 4 * 1024 * 1024;

        assert.ok(
            fs.statSync(photo).size < limit
        );

        assert.ok(
            fs.statSync(oversizedPhoto).size > limit
        );

        assert.ok(
            await (
                await visible(uploadButton)
            ).isEnabled()
        );

        assert.equal(
            await driver.findElement(
                photoInput
            ).getAttribute("type"),
            "file"
        );

        const original = await getPhotoSource();

        const temp = fs.mkdtempSync(
            path.join(os.tmpdir(), "ecopool-ui-")
        );

        try {

            const exact = path.join(
                temp,
                "exact-4mb.png"
            );

            const over = path.join(
                temp,
                "over-4mb-by-one-byte.png"
            );

            fs.writeFileSync(
                exact,
                pngAtSize(photo, limit)
            );

            fs.writeFileSync(
                over,
                pngAtSize(photo, limit + 1)
            );

            // Valid images and exact size boundary.

            for (const file of [photo, exact]) {

                await openProfile();

                await selectPhoto(file);

                await verifyPreview();

                console.log(
                    "Accepted preview size:",
                    fs.statSync(file).size,
                    "bytes"
                );

                await driver.sleep(1500);

                await click(button("Cancel"));

                await verifyPhotoUnchanged(original);

                console.log(
                    "Original photo restored after Cancel"
                );
            }

            // Invalid file type and oversized images.

            const invalidScenarios = [

                [
                    invalidFile,
                    "Please select a valid JPG, JPEG or PNG image."
                ],

                [
                    over,
                    "Image size should not exceed 4 MB."
                ],

                [
                    oversizedPhoto,
                    "Image size should not exceed 4 MB."
                ]
            ];

            for (const [file, message] of invalidScenarios) {

                await openProfile();

                await selectPhoto(file);

                await verifyProfileError(message);

                await verifyPhotoUnchanged(original);

                console.log(
                    "Rejected file; original photo preserved"
                );
            }

        } finally {

            fs.rmSync(temp, {
                recursive: true,
                force: true
            });
        }

        console.log(
            "No photo saved or uploaded to the server"
        );

        await driver.sleep(1500);
    });

    // Helper: Verify password validation messages.

    async function verifyPasswordMessage(expected) {

        const locator = By.xpath(
            `//*[normalize-space(text())="${expected}"]`
        );

        await driver.wait(async () => {

            const elements = await driver.findElements(
                locator
            );

            for (const element of elements) {

                if (
                    await element.isDisplayed() &&
                    (await element.getText()).trim() === expected
                ) {

                    return true;
                }
            }

            return false;

        }, 20000, `Expected message: ${expected}`);

        console.log("Validation:", expected);
    }

    // ==========================================
    // TC-10: Change Password interface
    // ==========================================

    it("TC-10: Should validate Change Password fields and visibility controls",
        async function () {

        await visible(button("Change Password"));

        const passwordFields = [

            [currentField, "current"],

            [newField, "new"],

            [confirmField, "confirm"]
        ];

        // Verify password masking and visibility toggles.

        for (const [locator, name] of passwordFields) {

            const element = await visible(locator);

            assert.equal(
                await element.getAttribute("type"),
                "password"
            );

            await fill(
                locator,
                "UiTestSample123!"
            );

            await click(
                By.css(
                    `button[aria-label='Show ${name} password']`
                )
            );

            assert.equal(
                await element.getAttribute("type"),
                "text"
            );

            await click(
                By.css(
                    `button[aria-label='Hide ${name} password']`
                )
            );

            assert.equal(
                await element.getAttribute("type"),
                "password"
            );

            console.log(
                `${name} password visibility toggle verified`
            );
        }

        const sample = "UiTestSample123!";

        const other = "UiTestDifferent123!";

        const empty =
            "Please fill in all password fields.";

        const scenarios = [

            [
                "All fields empty",
                "",
                "",
                "",
                empty
            ],

            [
                "Current password empty",
                "",
                sample,
                sample,
                empty
            ],

            [
                "New password empty",
                sample,
                "",
                sample,
                empty
            ],

            [
                "Confirm password empty",
                sample,
                sample,
                "",
                empty
            ],

            [
                "Seven-character password",
                sample,
                "Abc1234",
                "Abc1234",
                "New password must contain at least 8 characters."
            ],

            [
                "Mismatched passwords",
                sample,
                sample,
                other,
                "New passwords do not match."
            ],

            [
                "Same current and new password",
                sample,
                sample,
                sample,
                "New password must be different from your current password."
            ]
        ];

        for (const [
            name,
            current,
            next,
            confirm,
            message
        ] of scenarios) {

            await openProfile();

            await fill(currentField, current);

            await fill(newField, next);

            await fill(confirmField, confirm);

            await click(button("Change Password"));

            await verifyPasswordMessage(message);

            console.log("Passed:", name);
        }

        console.log(
            "No valid password change submitted"
        );

        await driver.sleep(1500);
    });
});