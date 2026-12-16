
const { Builder, By, until } = require("selenium-webdriver");
const assert = require("node:assert/strict");

describe("EcoPool Homepage Testing", function () {

    this.timeout(60000);

    let driver;

    before(async function () {

        console.log("Step 1: Initializing Selenium WebDriver");

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        console.log("Step 2: Chrome launched");

        await driver.sleep(2000);

        await driver.manage().window().maximize();

        console.log("Step 3: Browser maximized");

        await driver.sleep(2000);
    });

    it("Should open the EcoPool homepage successfully", async function () {

        console.log("Step 4: Navigating to EcoPool");

        await driver.get("https://ecopool-2026.vercel.app/");

        console.log("Step 5: Waiting for homepage to load");

        await driver.wait(
            until.elementLocated(By.tagName("body")),
            15000
        );

        await driver.sleep(5000);

        console.log("Step 6: Validating page title");

        const title = await driver.getTitle();

        console.log("Page Title:", title);

        assert.ok(
            title.toLowerCase().includes("ecopool"),
            "Expected EcoPool in the page title"
        );

        console.log("Homepage test passed successfully");

        await driver.sleep(5000);
    });

    after(async function () {

        if (driver) {

            console.log("Step 7: Closing Chrome");

            await driver.quit();

            console.log("Step 8: Testing completed");
        }
    });

});
