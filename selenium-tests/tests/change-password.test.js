
require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until } = require("selenium-webdriver");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

describe("EcoPool Change Password Testing", function () {

    this.timeout(180000);

    let driver;

    const BASE_URL = (process.env.BASE_URL || "")
        .replace(/\/+$/, "");

    const ID = process.env.REG_STUDENT_ID;
    const ORIGINAL_PASSWORD = process.env.REG_STUDENT_PASSWORD;

    let TEMP_PASSWORD;
    let WRONG_PASSWORD;

    const currentField = By.id("currentPassword");
    const newField = By.id("newPassword");
    const confirmField = By.id("confirmPassword");

    // Validate testing credentials

    before(function () {

        assert.ok(BASE_URL, "BASE_URL is missing");
        assert.ok(ID, "Student test ID is missing");
        assert.ok(
            ORIGINAL_PASSWORD,
            "Student test password is missing"
        );

        TEMP_PASSWORD = crypto
            .createHmac("sha256", ORIGINAL_PASSWORD)
            .update("EcoPool Selenium password test")
            .digest("hex")
            .slice(0, 24) + "Aa9!";

        WRONG_PASSWORD = crypto
            .randomBytes(16)
            .toString("hex") + "Aa9!";

        assert.notStrictEqual(
            TEMP_PASSWORD,
            ORIGINAL_PASSWORD
        );

        console.log("Testing credentials verified");
    });

    // Helper: Locate buttons

    function button(text) {

        return By.xpath(
            `//button[normalize-space()='${text}']`
        );
    }

    // Helper: Scroll and click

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

    // Helper: Logout if currently authenticated

    async function logoutIfNeeded() {

        const url = await driver.getCurrentUrl();

        if (
            url.startsWith(`${BASE_URL}/profile`) ||
            url.startsWith(`${BASE_URL}/student-dashboard`)
        ) {

            await clickElement(
                By.xpath(
                    "//header//button[normalize-space()='Logout']"
                )
            );

            await driver.wait(
                until.urlIs(`${BASE_URL}/login`),
                15000
            );
        }
    }

    // Helper: Attempt login with supplied password

    async function attemptLogin(password) {

        await logoutIfNeeded();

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
        ).sendKeys(password);

        await clickElement(
            By.css("form button[type='submit']")
        );

        const result = await driver.wait(
            async function () {

                const url = await driver.getCurrentUrl();

                if (
                    url === `${BASE_URL}/student-dashboard`
                ) {
                    return "SUCCESS";
                }

                if (url === `${BASE_URL}/login`) {

                    const text = await driver.findElement(
                        By.tagName("body")
                    ).getText();

                    const rejected =
                        /invalid|incorrect|wrong password|login failed|credentials do not match|authentication failed|user not found/i.test(text);

                    if (rejected) {
                        return "REJECTED";
                    }
                }

                return false;

            },
            30000
        );

        return result === "SUCCESS";
    }

    // Helper: Open profile page

    async function openProfile() {

        await driver.get(`${BASE_URL}/profile`);

        const field = await driver.wait(
            until.elementLocated(currentField),
            20000
        );

        await driver.wait(
            until.elementIsVisible(field),
            10000
        );

        await driver.executeScript(
            "arguments[0].scrollIntoView({block:'center'});",
            field
        );

        await driver.wait(async function () {

            const value = await driver.findElement(
                By.css(
                    "input[placeholder='Your institutional ID']"
                )
            ).getAttribute("value");

            return value.trim().toUpperCase() ===
                ID.trim().toUpperCase();

        }, 15000);

        console.log("Change Password section displayed");
    }

    // Helper: Fill individual password field

    async function fillField(locator, value) {

        const field = await driver.findElement(locator);

        await field.clear();

        if (value !== "") {
            await field.sendKeys(value);
        }
    }

    // Helper: Fill all password fields

    async function fillPasswords(current, next, confirm) {

        await fillField(currentField, current);

        await fillField(newField, next);

        await fillField(confirmField, confirm);
    }

    // Helper: Submit password change

    async function submitPasswordChange() {

        await clickElement(
            button("Change Password")
        );
    }

    // Helper: Verify validation or success message

    async function verifyMessage(expectedMessage) {

        const locator = By.xpath(
            `//*[normalize-space(text())="${expectedMessage}"]`
        );

        await driver.wait(
            async function () {

                const elements = await driver.findElements(
                    locator
                );

                for (const element of elements) {

                    if (
                        await element.isDisplayed() &&
                        (await element.getText()).trim() ===
                            expectedMessage
                    ) {
                        return true;
                    }
                }

                return false;

            },
            20000,
            `Expected message: ${expectedMessage}`
        );

        console.log("Message:", expectedMessage);
    }

    // Helper: Verify password visibility toggle

    async function verifyToggle(locator, fieldName) {

        const field = await driver.findElement(locator);

        assert.strictEqual(
            await field.getAttribute("type"),
            "password"
        );

        await clickElement(
            By.css(
                `button[aria-label='Show ${fieldName} password']`
            )
        );

        assert.strictEqual(
            await field.getAttribute("type"),
            "text"
        );

        await driver.sleep(1000);

        await clickElement(
            By.css(
                `button[aria-label='Hide ${fieldName} password']`
            )
        );

        assert.strictEqual(
            await field.getAttribute("type"),
            "password"
        );

        console.log(
            `${fieldName} password visibility toggle working`
        );
    }

    // Helper: Perform actual password change

    async function changePassword(current, next) {

        await fillPasswords(
            current,
            next,
            next
        );

        await submitPasswordChange();

        await verifyMessage(
            "Password changed successfully!"
        );

        console.log("Password change successful");
    }

    // Helper: Restore original account password

    async function restoreOriginalPassword() {

        const temporaryLogin = await attemptLogin(
            TEMP_PASSWORD
        );

        if (temporaryLogin) {

            await openProfile();

            await changePassword(
                TEMP_PASSWORD,
                ORIGINAL_PASSWORD
            );
        }

        const originalLogin = await attemptLogin(
            ORIGINAL_PASSWORD
        );

        assert.ok(
            originalLogin,
            "Original password restoration failed"
        );

        console.log(
            "Original password restored and login verified"
        );
    }

    // Helper: Safely test temporary password

    async function withTemporaryPassword(action) {

        try {

            await changePassword(
                ORIGINAL_PASSWORD,
                TEMP_PASSWORD
            );

            if (action) {
                await action();
            }

        } finally {

            // Attempt restoration even if a test fails

            await restoreOriginalPassword();
        }
    }

    // Open fresh Chrome browser before every test

    beforeEach(async function () {

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        assert.ok(
            await attemptLogin(ORIGINAL_PASSWORD),
            "Unable to login with original credentials"
        );

        console.log("Login successful");

        await openProfile();

        await driver.sleep(1000);
    });

    // PWD-01: Change Password section

    it("PWD-01: Should display Change Password section",
        async function () {

        assert.ok(
            await driver.findElement(currentField)
                .isDisplayed()
        );

        assert.ok(
            await driver.findElement(newField)
                .isDisplayed()
        );

        assert.ok(
            await driver.findElement(confirmField)
                .isDisplayed()
        );

        assert.ok(
            await driver.findElement(
                button("Change Password")
            ).isDisplayed()
        );

        console.log("All password fields displayed");

        await driver.sleep(2000);
    });

    // PWD-02: Password masking

    it("PWD-02: Should mask password fields by default",
        async function () {

        for (const locator of [
            currentField,
            newField,
            confirmField
        ]) {

            assert.strictEqual(
                await driver.findElement(locator)
                    .getAttribute("type"),
                "password"
            );
        }

        console.log("All password fields masked");
    });

    // PWD-03: Current password visibility

    it("PWD-03: Should toggle current password visibility",
        async function () {

        await verifyToggle(
            currentField,
            "current"
        );
    });

    // PWD-04: New password visibility

    it("PWD-04: Should toggle new password visibility",
        async function () {

        await verifyToggle(
            newField,
            "new"
        );
    });

    // PWD-05: Confirm password visibility

    it("PWD-05: Should toggle confirm password visibility",
        async function () {

        await verifyToggle(
            confirmField,
            "confirm"
        );
    });

    // PWD-06: All fields empty

    it("PWD-06: Should reject empty password fields",
        async function () {

        await fillPasswords("", "", "");

        await submitPasswordChange();

        await verifyMessage(
            "Please fill in all password fields."
        );

        await driver.sleep(2000);
    });

    // PWD-07: Empty current password

    it("PWD-07: Should reject empty current password",
        async function () {

        await fillPasswords(
            "",
            TEMP_PASSWORD,
            TEMP_PASSWORD
        );

        await submitPasswordChange();

        await verifyMessage(
            "Please fill in all password fields."
        );

        await driver.sleep(2000);
    });

    // PWD-08: Empty new password

    it("PWD-08: Should reject empty new password",
        async function () {

        await fillPasswords(
            ORIGINAL_PASSWORD,
            "",
            TEMP_PASSWORD
        );

        await submitPasswordChange();

        await verifyMessage(
            "Please fill in all password fields."
        );

        await driver.sleep(2000);
    });

    // PWD-09: Empty confirm password

    it("PWD-09: Should reject empty confirm password",
        async function () {

        await fillPasswords(
            ORIGINAL_PASSWORD,
            TEMP_PASSWORD,
            ""
        );

        await submitPasswordChange();

        await verifyMessage(
            "Please fill in all password fields."
        );

        await driver.sleep(2000);
    });

    // PWD-10: Short password

    it("PWD-10: Should reject password shorter than 8 characters",
        async function () {

        await fillPasswords(
            ORIGINAL_PASSWORD,
            "Ab12",
            "Ab12"
        );

        await submitPasswordChange();

        await verifyMessage(
            "New password must contain at least 8 characters."
        );

        await driver.sleep(2000);
    });

    // PWD-11: Password mismatch

    it("PWD-11: Should reject mismatched passwords",
        async function () {

        await fillPasswords(
            ORIGINAL_PASSWORD,
            TEMP_PASSWORD,
            WRONG_PASSWORD
        );

        await submitPasswordChange();

        await verifyMessage(
            "New passwords do not match."
        );

        await driver.sleep(2000);
    });

    // PWD-12: Same password

    it("PWD-12: Should reject new password same as current",
        async function () {

        await fillPasswords(
            ORIGINAL_PASSWORD,
            ORIGINAL_PASSWORD,
            ORIGINAL_PASSWORD
        );

        await submitPasswordChange();

        await verifyMessage(
            "New password must be different from your current password."
        );

        await driver.sleep(2000);
    });

    // PWD-13: Incorrect current password

    it("PWD-13: Should reject incorrect current password",
        async function () {

        await fillPasswords(
            WRONG_PASSWORD,
            TEMP_PASSWORD,
            TEMP_PASSWORD
        );

        await submitPasswordChange();

        await verifyMessage(
            "Current password is incorrect."
        );

        await driver.sleep(2000);
    });

    // PWD-14: Valid password change

    it("PWD-14: Should change password successfully",
        async function () {

        await withTemporaryPassword(
            async function () {

                console.log(
                    "Valid password change accepted"
                );

                await driver.sleep(2000);
            }
        );
    });

    // PWD-15: Old password rejection

    it("PWD-15: Should reject login using old password",
        async function () {

        await withTemporaryPassword(
            async function () {

                const oldLogin = await attemptLogin(
                    ORIGINAL_PASSWORD
                );

                assert.strictEqual(
                    oldLogin,
                    false,
                    "Old password should not be accepted"
                );

                console.log(
                    "Old password rejected successfully"
                );

                await driver.sleep(2000);
            }
        );
    });

    // PWD-16: New password login

    it("PWD-16: Should allow login using new password",
        async function () {

        await withTemporaryPassword(
            async function () {

                const newLogin = await attemptLogin(
                    TEMP_PASSWORD
                );

                assert.ok(
                    newLogin,
                    "New password login failed"
                );

                console.log(
                    "New password login successful"
                );

                await driver.sleep(2000);
            }
        );
    });

    // PWD-17: Restore original password

    it("PWD-17: Should restore original account password",
        async function () {

        await withTemporaryPassword();

        const url = await driver.getCurrentUrl();

        assert.strictEqual(
            url,
            `${BASE_URL}/student-dashboard`
        );

        console.log(
            "Original account credentials verified"
        );

        await driver.sleep(2000);
    });

    // Close Chrome after each test

    afterEach(async function () {

        if (driver) {

            await driver.quit();

            driver = null;
        }
    });

});
