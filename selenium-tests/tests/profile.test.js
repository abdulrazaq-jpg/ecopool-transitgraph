
require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until, Key } = require("selenium-webdriver");
const assert = require("node:assert/strict");

describe("EcoPool Profile Management Testing", function () {

    this.timeout(120000);

    let driver;
    let originalProfile;
    let profileModified = false;

    const BASE_URL = process.env.BASE_URL;
    const ID = process.env.REG_STUDENT_ID;
    const PASSWORD = process.env.REG_STUDENT_PASSWORD;

    const dashboard = "/student-dashboard";

    const profileForm = By.xpath(
        "//form[.//input[@name='fullName']]"
    );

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

    // Verify environment configuration

    before(function () {

        assert.ok(BASE_URL, "BASE_URL is missing");
        assert.ok(ID, "Student test ID is missing");
        assert.ok(PASSWORD, "Student test password is missing");
    });

    // Helper: Click a visible element

    async function clickElement(locator) {

        const element = await driver.wait(
            until.elementLocated(locator),
            15000
        );

        await driver.executeScript(
            "arguments[0].scrollIntoView({block:'center'});",
            element
        );

        await driver.wait(
            until.elementIsVisible(element),
            10000
        );

        await driver.wait(
            until.elementIsEnabled(element),
            10000
        );

        await driver.sleep(500);

        await element.click();
    }

    // Helper: Find button by text

    function button(text) {

        return By.xpath(
            `//button[normalize-space()='${text}']`
        );
    }

    // Helper: Login

    async function login() {

        await driver.get(`${BASE_URL}/login`);

        await driver.wait(
            until.elementLocated(By.id("institutionalId")),
            15000
        );

        await driver.findElement(
            By.id("institutionalId")
        ).sendKeys(ID);

        await driver.findElement(
            By.id("password")
        ).sendKeys(PASSWORD);

        await clickElement(
            By.css("form button[type='submit']")
        );

        await driver.wait(
            until.urlIs(`${BASE_URL}${dashboard}`),
            30000
        );

        console.log("Login successful");
    }

    // Helper: Open profile page

    async function openProfile() {

        await driver.get(`${BASE_URL}/profile`);

        await driver.wait(
            until.elementLocated(fields.fullName),
            20000
        );

        await driver.wait(
            async () => {

                const value = await driver.findElement(
                    fields.institutionalId
                ).getAttribute("value");

                return value.trim().toUpperCase() ===
                    ID.trim().toUpperCase();
            },
            15000
        );
    }

    // Helper: Read current profile information

    async function readProfile() {

        const data = {};

        for (const [name, locator] of Object.entries(fields)) {

            data[name] = await driver.findElement(
                locator
            ).getAttribute("value");
        }

        return data;
    }

    // Helper: Enable editing

    async function editProfile() {

        await clickElement(button("Edit Profile"));

        await driver.wait(
            until.elementIsEnabled(
                await driver.findElement(fields.fullName)
            ),
            10000
        );
    }

    // Helper: Update input field

    async function setField(name, value) {

        const element = await driver.findElement(
            fields[name]
        );

        await driver.executeScript(
            "arguments[0].scrollIntoView({block:'center'});",
            element
        );

        await element.click();

        await element.sendKeys(
            Key.chord(Key.CONTROL, "a"),
            Key.BACK_SPACE
        );

        if (value !== "") {
            await element.sendKeys(value);
        }
    }

    // Helper: Save profile

    async function saveProfile() {

        await clickElement(button("Save Changes"));
    }

    // Helper: Verify successful update

    async function verifySuccess() {

        const success = await driver.wait(
            until.elementLocated(
                By.xpath(
                    "//form[.//input[@name='fullName']]//div[contains(@class,'text-green-800')]"
                )
            ),
            25000
        );

        await driver.wait(
            until.elementIsVisible(success),
            10000
        );

        assert.strictEqual(
            await success.getText(),
            "Profile updated successfully!"
        );
    }

    // Helper: Verify profile validation errors

    async function verifyError(expectedMessage) {

        const error = await driver.wait(
            until.elementLocated(
                By.xpath(
                    "//form[.//input[@name='fullName']]//div[contains(@class,'text-red-700')]"
                )
            ),
            15000
        );

        await driver.wait(
            until.elementIsVisible(error),
            10000
        );

        assert.strictEqual(
            await error.getText(),
            expectedMessage
        );

        console.log("Validation:", await error.getText());
    }

    // Helper: Compare editable profile information

    function verifyProfile(actual, expected) {

        for (const field of [
            "fullName",
            "phone",
            "department"
        ]) {

            assert.strictEqual(
                actual[field],
                expected[field],
                `${field} does not match`
            );
        }
    }

    // Helper: Restore original profile

    async function restoreProfile() {

        await openProfile();

        await editProfile();

        await setField(
            "fullName",
            originalProfile.fullName
        );

        await setField(
            "phone",
            originalProfile.phone
        );

        await setField(
            "department",
            originalProfile.department
        );

        await saveProfile();

        await verifySuccess();

        await driver.navigate().refresh();

        await openProfile();

        verifyProfile(
            await readProfile(),
            originalProfile
        );

        profileModified = false;

        console.log("Original profile restored successfully");
    }

    // Helper: Save temporary profile changes

    async function updateProfile() {

        const updatedProfile = {
            fullName: "EcoPool Selenium Test User",
            phone: process.env.REG_STUDENT_CONTACT,
            department: "Selenium Testing Department"
        };

        await editProfile();

        await setField(
            "fullName",
            updatedProfile.fullName
        );

        await setField(
            "phone",
            updatedProfile.phone
        );

        await setField(
            "department",
            updatedProfile.department
        );

        // Mark before submission so cleanup is attempted
        // even if a later assertion fails.

        profileModified = true;

        await saveProfile();

        await verifySuccess();

        verifyProfile(
            await readProfile(),
            updatedProfile
        );

        console.log("Profile updated successfully");

        return updatedProfile;
    }

    // Launch Chrome before each test

    beforeEach(async function () {

        profileModified = false;
        originalProfile = null;

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        await login();

        await openProfile();

        originalProfile = await readProfile();

        await driver.sleep(1500);
    });

    // PROFILE-01: Profile page loading

    it("PROFILE-01: Should display profile page",
        async function () {

        const heading = await driver.findElement(
            By.xpath("//h1[normalize-space()='My Profile']")
        );

        assert.ok(await heading.isDisplayed());

        assert.ok(
            await driver.findElement(profileForm).isDisplayed()
        );

        console.log("Profile page displayed");

        await driver.sleep(2000);
    });

    // PROFILE-02: Existing user information

    it("PROFILE-02: Should display existing user details",
        async function () {

        const data = await readProfile();

        assert.ok(data.fullName.trim().length >= 2);

        assert.ok(data.email.includes("@"));

        assert.ok(/^[6-9]\d{9}$/.test(data.phone));

        assert.strictEqual(
            data.institutionalId.toUpperCase(),
            ID.trim().toUpperCase()
        );

        assert.strictEqual(data.accountType, "Student");

        console.log("Existing user details displayed correctly");
    });

    // PROFILE-03: Default read-only mode

    it("PROFILE-03: Should disable fields in view mode",
        async function () {

        for (const locator of Object.values(fields)) {

            assert.strictEqual(
                await driver.findElement(locator).isEnabled(),
                false
            );
        }

        console.log("Profile is read-only by default");
    });

    // PROFILE-04: Edit mode

    it("PROFILE-04: Should enable editable fields",
        async function () {

        await editProfile();

        for (const field of [
            "fullName",
            "phone",
            "department"
        ]) {

            assert.ok(
                await driver.findElement(
                    fields[field]
                ).isEnabled()
            );
        }

        console.log("Profile editing enabled");

        await driver.sleep(2000);
    });

    // PROFILE-05: Read-only institutional information

    it("PROFILE-05: Should protect institutional information",
        async function () {

        await editProfile();

        for (const field of [
            "email",
            "institutionalId",
            "accountType"
        ]) {

            assert.strictEqual(
                await driver.findElement(
                    fields[field]
                ).isEnabled(),
                false
            );
        }

        console.log("Institutional information cannot be edited");
    });

    // PROFILE-06: Cancel editing

    it("PROFILE-06: Should discard unsaved changes",
        async function () {

        await editProfile();

        await setField(
            "fullName",
            "Temporary Unsaved Name"
        );

        await setField(
            "department",
            "Temporary Department"
        );

        await driver.sleep(1500);

        await clickElement(button("Cancel"));

        assert.deepStrictEqual(
            await readProfile(),
            originalProfile
        );

        console.log("Unsaved changes discarded");
    });

    // PROFILE-07: Empty name

    it("PROFILE-07: Should reject empty full name",
        async function () {

        await editProfile();

        await setField("fullName", "");

        await saveProfile();

        await verifyError(
            "Full name must contain at least 2 characters."
        );

        await driver.sleep(2000);
    });

    // PROFILE-08: Single-character name

    it("PROFILE-08: Should reject single-character name",
        async function () {

        await editProfile();

        await setField("fullName", "A");

        await saveProfile();

        await verifyError(
            "Full name must contain at least 2 characters."
        );

        await driver.sleep(2000);
    });

    // PROFILE-09: Short phone number

    it("PROFILE-09: Should reject short phone number",
        async function () {

        await editProfile();

        await setField("phone", "98765");

        await saveProfile();

        await verifyError(
            "Please enter a valid 10-digit Indian mobile number."
        );

        await driver.sleep(2000);
    });

    // PROFILE-10: Invalid phone prefix

    it("PROFILE-10: Should reject invalid phone prefix",
        async function () {

        await editProfile();

        await setField("phone", "1234567890");

        await saveProfile();

        await verifyError(
            "Please enter a valid 10-digit Indian mobile number."
        );

        await driver.sleep(2000);
    });

    // PROFILE-11: Successful profile update

    it("PROFILE-11: Should save valid profile changes",
        async function () {

        await updateProfile();

        await driver.sleep(3000);
    });

    // PROFILE-12: Persistence after refresh

    it("PROFILE-12: Should persist changes after refresh",
        async function () {

        const updated = await updateProfile();

        await driver.navigate().refresh();

        await openProfile();

        verifyProfile(
            await readProfile(),
            updated
        );

        console.log("Profile changes persisted after refresh");

        await driver.sleep(3000);
    });

    // PROFILE-13: Persistence after re-login

    it("PROFILE-13: Should persist changes after re-login",
        async function () {

        const updated = await updateProfile();

        await clickElement(
            By.xpath(
                "//header//button[normalize-space()='Logout']"
            )
        );

        await driver.wait(
            until.urlIs(`${BASE_URL}/login`),
            15000
        );

        await login();

        await openProfile();

        verifyProfile(
            await readProfile(),
            updated
        );

        console.log("Profile changes persisted after re-login");

        await driver.sleep(3000);
    });

    // PROFILE-14: Restore original profile

    it("PROFILE-14: Should restore original profile information",
        async function () {

        await updateProfile();

        await restoreProfile();

        verifyProfile(
            await readProfile(),
            originalProfile
        );

        await driver.sleep(2000);
    });

    // PROFILE-15: Dashboard navigation

    it("PROFILE-15: Should navigate back to dashboard",
        async function () {

        await clickElement(
            By.xpath(
                "//main//a[contains(normalize-space(.),'Back to Dashboard')]"
            )
        );

        await driver.wait(
            until.urlIs(`${BASE_URL}${dashboard}`),
            15000
        );

        console.log("Dashboard navigation successful");

        await driver.sleep(2000);
    });

    // Restore modified data and close Chrome

    afterEach(async function () {

        if (driver) {

            try {

                if (profileModified && originalProfile) {

                    await restoreProfile();
                }

            } finally {

                await driver.quit();

                driver = null;
            }
        }
    });

});
