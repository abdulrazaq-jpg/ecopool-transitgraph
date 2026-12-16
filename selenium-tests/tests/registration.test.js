
require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until } = require("selenium-webdriver");
const assert = require("node:assert/strict");

describe("EcoPool Registration Testing", function () {

    this.timeout(120000);

    let driver;

    const BASE_URL = process.env.BASE_URL;
    const ID = process.env.TEST_INSTITUTIONAL_ID;
    const ACCOUNT_TYPE = process.env.TEST_ACCOUNT_TYPE;

    // Sample registration data

    const sampleData = {
        accountType: "Student",
        institutionalId: "INVALID_TEST_ID_" + Date.now(),
        contactNumber: "6000000000",
        password: "TestPassword123!",
        confirmPassword: "TestPassword123!"
    };

    // Verify environment configuration

    before(function () {

        assert.ok(BASE_URL, "BASE_URL is missing");

        assert.ok(ID, "Test Institutional ID is missing");

        assert.ok(
            ["Student", "Faculty"].includes(ACCOUNT_TYPE),
            "Invalid TEST_ACCOUNT_TYPE"
        );
    });

    // Open Chrome before every test

    beforeEach(async function () {

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        await driver.get(`${BASE_URL}/register`);

        await driver.wait(
            until.elementLocated(By.name("accountType")),
            15000
        );

        await driver.sleep(2000);
    });

    // Helper: Select account type

    async function selectAccountType(type) {

        await driver.findElement(
            By.name("accountType")
        ).click();

        await driver.findElement(
            By.css(
                `select[name='accountType'] option[value='${type}']`
            )
        ).click();
    }

    // Helper: Fill registration form

    async function fillForm(overrides = {}) {

        const data = {
            ...sampleData,
            ...overrides
        };

        if (data.accountType) {
            await selectAccountType(data.accountType);
        }

        const fields = [
            "institutionalId",
            "contactNumber",
            "password",
            "confirmPassword"
        ];

        for (const field of fields) {

            if (data[field]) {

                await driver.findElement(
                    By.name(field)
                ).sendKeys(data[field]);
            }
        }

        await driver.sleep(1500);
    }

    // Helper: Submit registration form

    async function submitForm() {

        await driver.findElement(
            By.css("form button[type='submit']")
        ).click();
    }

    // Helper: Read application error

    async function getErrorMessage() {

        const error = await driver.wait(
            until.elementLocated(
                By.css("[role='alert']")
            ),
            25000
        );

        await driver.wait(
            until.elementIsVisible(error),
            5000
        );

        return await error.getText();
    }

    // Helper: Verify native field validation

    async function checkValidity(field, property) {

        return await driver.executeScript(
            `
            return document.querySelector(
                '[name="' + arguments[0] + '"]'
            ).validity[arguments[1]];
            `,
            field,
            property
        );
    }

    // REG-01: Registration page loading

    it("REG-01: Should display registration form",
        async function () {

        const fields = [
            "accountType",
            "institutionalId",
            "contactNumber",
            "password",
            "confirmPassword"
        ];

        for (const field of fields) {

            const element = await driver.findElement(
                By.name(field)
            );

            assert.ok(
                await element.isDisplayed(),
                `${field} is not displayed`
            );
        }

        const button = await driver.findElement(
            By.css("form button[type='submit']")
        );

        assert.ok(await button.isDisplayed());

        console.log("All registration fields displayed");

        await driver.sleep(3000);
    });

    // REG-02: Account type selection

    it("REG-02: Should allow Student and Faculty selection",
        async function () {

        for (const type of ["Student", "Faculty"]) {

            await selectAccountType(type);

            const selected = await driver.findElement(
                By.name("accountType")
            ).getAttribute("value");

            assert.strictEqual(selected, type);

            console.log("Account type selected:", type);

            await driver.sleep(2000);
        }
    });

    // REG-03: Empty form

    it("REG-03: Should prevent empty form submission",
        async function () {

        await submitForm();

        const valid = await driver.executeScript(
            "return document.querySelector('form').checkValidity();"
        );

        assert.strictEqual(valid, false);

        console.log("Empty registration form rejected");

        await driver.sleep(3000);
    });

    // REG-04: Missing account type

    it("REG-04: Should reject missing account type",
        async function () {

        await fillForm({
            accountType: ""
        });

        await submitForm();

        assert.strictEqual(
            await checkValidity(
                "accountType",
                "valueMissing"
            ),
            true
        );

        console.log("Missing account type rejected");

        await driver.sleep(3000);
    });

    // REG-05: Missing Institutional ID

    it("REG-05: Should reject empty Institutional ID",
        async function () {

        await fillForm({
            institutionalId: ""
        });

        await submitForm();

        assert.strictEqual(
            await checkValidity(
                "institutionalId",
                "valueMissing"
            ),
            true
        );

        console.log("Empty Institutional ID rejected");

        await driver.sleep(3000);
    });

    // REG-06: Invalid mobile number length

    it("REG-06: Should reject short mobile number",
        async function () {

        await fillForm({
            contactNumber: "600123"
        });

        await submitForm();

        assert.strictEqual(
            await checkValidity(
                "contactNumber",
                "patternMismatch"
            ),
            true
        );

        console.log("Short mobile number rejected");

        await driver.sleep(3000);
    });

    // REG-07: Invalid mobile number starting digit

    it("REG-07: Should reject invalid mobile number prefix",
        async function () {

        await fillForm({
            contactNumber: "1234567890"
        });

        await submitForm();

        assert.strictEqual(
            await checkValidity(
                "contactNumber",
                "patternMismatch"
            ),
            true
        );

        console.log("Invalid mobile number rejected");

        await driver.sleep(3000);
    });

    // REG-08: Short password

    it("REG-08: Should reject password shorter than 8 characters",
        async function () {

        await fillForm({
            password: "abc123",
            confirmPassword: "abc123"
        });

        await submitForm();

        assert.strictEqual(
            await checkValidity(
                "password",
                "tooShort"
            ),
            true
        );

        console.log("Short password rejected");

        await driver.sleep(3000);
    });

    // REG-09: Password mismatch

    it("REG-09: Should reject mismatched passwords",
        async function () {

        await fillForm({
            password: "TestPassword123!",
            confirmPassword: "DifferentPassword123!"
        });

        await submitForm();

        const error = await getErrorMessage();

        assert.strictEqual(
            error,
            "Passwords do not match."
        );

        console.log("Error:", error);

        await driver.sleep(3000);
    });

    // REG-10: Invalid Student Institutional ID

    it("REG-10: Should reject invalid Student ID",
        async function () {

        await fillForm({
            accountType: "Student"
        });

        await submitForm();

        const error = await getErrorMessage();

        assert.strictEqual(
            error,
            "Invalid student institutional ID."
        );

        console.log("Error:", error);

        await driver.sleep(3000);
    });

    // REG-11: Invalid Faculty Institutional ID

    it("REG-11: Should reject invalid Faculty ID",
        async function () {

        await fillForm({
            accountType: "Faculty"
        });

        await submitForm();

        const error = await getErrorMessage();

        assert.strictEqual(
            error,
            "Invalid faculty institutional ID."
        );

        console.log("Error:", error);

        await driver.sleep(3000);
    });

    // REG-12: Duplicate registration

    it("REG-12: Should reject an already registered account",
        async function () {

        await fillForm({
            accountType: ACCOUNT_TYPE,
            institutionalId: ID
        });

        await submitForm();

        const error = await getErrorMessage();

        const expectedMessages = [
            "Email is already registered.",
            "Institutional ID is already registered.",
            "Email or institutional ID is already registered."
        ];

        assert.ok(
            expectedMessages.includes(error),
            `Unexpected error: ${error}`
        );

        console.log("Duplicate registration rejected");
        console.log("Error:", error);

        await driver.sleep(3000);
    });

    // REG-13: Login navigation

    


it("REG-13: Should navigate back to login page",
    async function () {

    const loginLink = await driver.wait(
        until.elementLocated(
            By.xpath(
                "//div[contains(normalize-space(.), 'Already have an account?')]/a[@href='/login']"
            )
        ),
        15000
    );

    // Scroll the Login link to the center of the screen
    await driver.executeScript(
        "arguments[0].scrollIntoView({block: 'center', inline: 'center'});",
        loginLink
    );

    await driver.wait(
        until.elementIsVisible(loginLink),
        10000
    );

    await driver.wait(
        until.elementIsEnabled(loginLink),
        10000
    );

    await driver.sleep(1500);

    // Click the Login link
    await loginLink.click();

    await driver.wait(
        until.urlIs(`${BASE_URL}/login`),
        15000
    );

    await driver.wait(
        until.elementLocated(
            By.id("institutionalId")
        ),
        15000
    );

    console.log("Login navigation successful");

    await driver.sleep(3000);
});
    // Close Chrome after every test

    afterEach(async function () {

        if (driver) {

            await driver.quit();

            driver = null;
        }
    });

});