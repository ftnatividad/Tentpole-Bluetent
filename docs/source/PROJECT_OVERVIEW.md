BLUE TENT BURGERS AND SHAKES INFORMATION SYSTEMS PROJECT

PROJECT OVERVIEW AND BACKGROUND

A group of Industrial Engineering students from Saint Louis University in Baguio City is conducting a real-world capstone study in partnership with Blue Tent Burgers and Shakes, a family-operated food business located at 58 Siapno Road, Pacdal, Baguio City. The business sells burgers, sandwiches, fruit shakes, coffee, and other food and beverage items. It operates six days a week from 12:00 NN to 6:00 PM out of the family residence, where the home kitchen, pantry, freezer, and family dining table serve as the preparation, storage, and assembly areas during operating hours. Orders are received directly through walk-in customers, SMS, chats, and phone calls, as well as through the GrabFood delivery platform.

This initiative is part of two paired university capstones: Operations Management and Information Systems. While the Operations Management study focuses on establishing physical Standard Operating Procedures (SOPs), exact gram portioning, and workflow consistency, the Information Systems project focuses on designing and building an integrated digital system to capture operational data, calculate true product costs, track expenses, and provide management with a clear profitability dashboard.

THE CORE BUSINESS PROBLEM

Although Blue Tent Burgers and Shakes generates consistent daily sales, its operational and financial records are currently fragmented and heavily reliant on the owners' memory and experience. Recipes, batch mixes, ingredient weights, and assembly portions are not yet formally stored in a digital database. While grocery purchases and buns, ketchup, and ice deliveries generate physical receipts, daily wet market purchases for fresh produce are paid in cash with no official receipts and highly volatile prices. Because sales data, grocery receipts, wet market spending, and recipe costs are not connected, management cannot accurately see the true raw material cost of each menu item, where expenses are going, or how much net profit is actually being earned. Furthermore, without standardized digital records and procedures, scaling the business or replicating it into future branches or franchises is difficult.

PROJECT GOALS AND OBJECTIVES

The primary goal of this project is to build a standardized, transferable operational information system that organizes business data, automates calculations, and equips management with reliable financial and operational visibility. Specifically, the system is designed to achieve five outcomes:

1\. Replace an unusable third-party Point of Sale (POS) app with a bespoke, custom-built web-based POS application tailored to the store's exact menu and pricing rules, adapted for use on tablets and mobile phones.

2\. Standardize all operational entities—including raw ingredients, packaging materials, prepped sub-recipes, and final menu items—using unique identification codes (SKUs and Product IDs).

3\. Capture all procurement expenses, including both official grocery receipts and volatile cash-only wet market purchases, and convert package prices into standard unit costs per gram, milliliter, or piece.

4\. Establish a multi-level Bill of Materials (BOM) that links ingredient costs, sub-recipe batch yields, packaging costs, and biodegradable trim waste to automatically compute the exact Cost of Goods Sold (COGS) and gross profit margin for every menu item across both Store and GrabFood channels.

5\. Having a database where management can access and edit themselves to enable the adding/editing/removing of menu, ingredient, structure, costing, and other vital business operation data and still be reflective, usable, and sustainable after.

6\. Deliver a management dashboard and reporting system–that is shared with the POS app host–that turns daily sales and expense data into clear insights for pricing, cost control, and future business expansion. Daily sales, top items, gross margin, last 30 day finances, estimated profits, purchases vs. sales are among the info to be displayed. With the ability to export archived data such as past years or quarters, to have these archives locally saved in drives wherever management sees fit.

The goal is to build a comprehensive web-based business software. First is to build a bespoke POS app that is web-hosted for a small restaurant that can export reports of the inputs and print receipts in a generic 58mm thermal printer. It does not have to accommodate multiple user log-ins, nor does it have to include complicated payment options--all payments for now are not classified by mode yet--just cash for now. and it should accommodate sub options per main item. It should have the ability for management to input the item details and prices which allows for future menu editing and price adjustments.

CRITICAL PROJECT UPDATE: THE BESPOKE POS SOFTWARE

During the course of the project, the store's previous POS application (Kyte) suddenly became unusable and unfeasible to maintain. Evaluating alternative off-the-shelf POS applications revealed a major operational incompatibility: standard POS apps apply modifier groups (such as Single, Double, Triple, and Quadruple burger stacks) globally with uniform pricing rules across every item. Blue Tent Burgers and Shakes requires item-specific stack pricing, where a Burger Fries stack (Single through Quadruple) has completely different prices from a TLC burger stack (Single through Quadruple).

Because of this, the project scope has expanded to include the design and development of a bespoke POS software application built on a web interface compatible with large tablet devices, and phones. Larger screens can accommodate more information to display simultaneously.

Considering that the project now includes the creation of a new POS app, existing data provided in the current POS app (Kyte) such as Order Numbers and the Power Query data cleanup in the Excel file, and how the build of the current files are centered around how Kyte’s CSV exports would ultimately be irrelevant once the new system is in place.

This suggests that the backbone, systems, functions, tracking and displays of the new system is to be built directly fit for the new POS application and its exported inputs, instead of adapting to an old system the business would no longer use.

Existing data that will be carried over in building the new systems will be but not limited to: The encoded grocery receipts that pull current and updated prices of each ingredient and match them in the BOM. The multi-level Bill of Materials that links ingredient costs, sub-recipe ingredients and batch yields, packaging costs, wet market prices, biodegradable trim waste, among others.

The urgent, core requirements of this bespoke POS application are:

1\. Item-Specific Variant Pricing and SKUs: Each menu item will carry its own unique Product ID and independent pricing for Single, Double, Triple, and Quadruple variants.

2\. Channel Order Selection: Before an order is recorded, the cashier will select the sales channel (Store or Grab). Once selected, the menu buttons will visually display the exact same clean item names (such as Burger Fries) rather than having duplicate Store and GrabFood buttons sitting side by side. Selecting the channel automatically applies the correct corresponding price, eliminating accidental pricing and input errors.

3\. GrabFood Booking Number Printing: When the GrabFood channel is selected, the app will prompt the cashier to enter the GrabFood booking number. This number will print directly onto the order receipt, eliminating the current manual step of handwriting booking numbers on packaging before dispatch.

4\. Immediate Receipt Printing: The app will handle fast order entry and direct receipt printing so cashiers can input orders immediately as customers state them. As a future operational improvement, the team also recommends mounting a stationary tablet at the counter so cashiers can punch orders directly instead of writing them on paper first.

5\. The system must be able to be modified by management to accommodate future menu revisions, additions, removals, and price adjustments. With options to attach a photo to further aid in faster order inputs

OPTIONAL FUTURE EXPANSIONS FOR THE BESPOKE SYSTEM

While POS order entry and receipt printing are the urgent priorities, the bespoke POS architecture is being designed to support several high-value optional upgrades as the business grows:

1\. Kitchen Kanban Display and Component Splitting: Each menu item in the POS will be programmed to break down into its exact cookable components (patty count, fries count, bacon count). In the future, this data can feed directly into a visual Kitchen Kanban display for the cook and assembler. Currently, the cashier, assembler, and cook have to mentally decode complex orders (such as figuring out how many patties and bacon portions are in a Triple Bacon Burger) and verbally confirm counts back and forth, which risks human error and miscommunication. A kitchen display would allow the cook to see exact cooking counts immediately and the assembler to see the exact build list without reading printed receipts, arranged in a First Come First Serve queue and orders made in advance queued for before the customer stated pick-up time. This Kanban display starts by displaying the broken down components as the order has been punched, and the cook then checks/verifies/clears it themselves once a component has been cooked and dispatched to assembly. A separate section in the display then shows the menu item to be assembled, relevant to the assembler this time. For now, this display is limited to one physical screen, with flexibility to divide it across multiple displays/windows as the system gets expanded. This display, as of present, will start in a tablet device

2\. Given the POS will be web-hosted, this presents the opportunity to integrate the entire system, tracker and dashboards included, into an all-in-one solution. Instead of having to rely on spreadsheets and multiple softwares to handle information and displays, while eliminating multiple devices and data linking and bridging, and subsequently having the POS inputs reflect in real-time, in contrast to the present method of perioding CSV exporting.

3\. An administrative interface can allow the owners to directly update volatile raw material costs (especially wet market items without receipts) straight into the costing database. In other words, every single variable that does not affect core functionality can be edited.

OPERATIONAL WORKFLOW AND BUSINESS RULES

To ensure the information system reflects how the business actually operates, the following real-world rules and workflows govern the system design:

1\. Daily Lot-for-Lot Perishables: The store purchases meat and fresh produce daily in quantities meant to be sold out the same day, freezing only minimal leftover patties. Because spoilage is near zero, the system deliberately excludes complex live perpetual inventory stock-counting and instead focuses on procurement tracking, recipe costing, and profitability.

2\. Biodegradable Waste and Edible Yield: The student team has gathered biodegradable waste data by recording the average gram weights of inedible trim parts from fruits and vegetables (such as wilted outer lettuce leaves and fruit peels). Rather than forcing staff to weigh trash daily, these measurements are built into the system as an Edible Yield Percentage. This automatically adjusts the usable cost per gram of fresh produce so trim loss is accurately reflected in every menu item's cost.

3\. Sales Channels and Cash Flow Timing: Direct store sales (walk-in, SMS, chat, call) are paid immediately via cash, e-wallet, or online bank transfers. Payment method will not be required. GrabFood orders carry a platform markup calculated so that the net income remitted to the store equals the walk-in store price. However, GrabFood remits funds to the store's bank account the next day before noon for Monday through Thursday sales, and holds all Friday, Saturday, and Sunday sales until Monday before noon. The system accounts for this channel and settlement distinction.

4\. Menu Revisions and Historical Continuity: Prior to the last week of September, the store downsized its menu (removing Bacon Fries, Chili Bacon, and BLT), increased prices, renamed certain items (such as changing Colossal to Quadruple and standardizing Chick n' Mac and Chick n’ Fries), and revised its POS structure. The database uses a many-to-one Product Mapping structure and effective-dated price history so that both older historical sales and new revised POS exports map cleanly to the same Product IDs without distorting past financial reports.

EXISTING DIGITAL FILES AND DATA ARCHITECTURE

The analytical backbone of the project currently resides in a structured Microsoft Excel workbook named BT_Financial_System.xlsx (evolved from BT_Inventory.xlsx). It contains the following core components:

1\. POS Dump, POS_Raw, and qProductMapping: Contains over one year of historical POS transaction data (3,685 orders totaling over 1.43 million pesos in sales). Because the old POS packed multiple items into single text cells, an automated PowerQuery pipeline was built to split bundled orders into individual item rows, tag the sales channel (Store vs. GrabFood), and assign standardized Product IDs.

2\. Purchases: Contains 769 encoded historical purchase records from grocery and bakery receipts, tracking transaction IDs, dates, merchants, pack costs, quantities, and unit conversions. Ongoing cleanup separates business expenses from household expenses and integrates wet market purchase logs.

3\. Product Master: The central catalog of 90 standardized items, categorized with unique IDs for Raw Ingredients (ING), Packaging (PKG), and Prepped Sub-Recipes (RCP), along with package sizes and edible yield percentages.

4\. Product Mapping: The translation table that links old and new POS item names to standardized menu Product IDs (Burgers, Bites/Sides, and Beverages) while flagging discontinued items as inactive.

5\. Upcoming System Modules: Before finalizing the executive Dashboard, the team is completing the Sub-Recipe Bill of Materials (batch gram costs for patties, sauces, chili, and syrups), the Menu Bill of Materials (per-serving gram and packaging costs for all active menu items), and the Menu Price table (post-revision prices are the only data present, as pre-revision or old prices would only be relevant if the store’s past performance is needed to be known). As of writing, the team is currently still unable to obtain ingredient cost data and the gram measurement of a few portions. The POS still remains to be the top priority to get functioning and usable.

WORKFLOW

First is the user toggles which channel, if it's Store (walk-in, direct transaction), or if it's via GrabFood (an online food ordering platform). This toggle switch is not a precursor step but it lives around switchable at any moment. like an A mode B mode toggle. For the ordering area, there would be 10 main food items, and nine of those food items have their own unique set of options to choose from. To elaborate, six items are burgers, and those six burgers have option groups; single, double, triple, and quadruple--with their own respective prices. This applies to three other food items.

Grab mode has its own set of prices, where GrabFood has a percentage markup. Once toggled, the respective prices switch immediately, the so-called "mode B" prices. Moreover, being in Grab mode must require the user to input in a number field; the order number that the Grab app provides is formatted as "GF-XXX" where GF- is the fixed prefix. This GF- number will be printed visibly on the top of the printed receipts.

The exported data from the POS side will then transfer to the tracking side of the software, as explained in the attached files. It would also accommodate being able to split each order item by parts for the cook to use as information as to what specific components are to be cooked, instead of having to decode and break down each individual part there is in a burger for instance, they will instead be shown a display on the queued cookable component count.

This system does not keep track of inventory counts, only purchases and their costs, and income and sales. To which profitability can be found.

Propose a database stack and stick to it.

SUMMARY OF PROJECT VALUE

What began as an operational tracking and Excel dashboard study has evolved into a comprehensive, real-world information systems solution. By combining a custom POS application with a standardized relational costing database, edible yield waste accounting, and an automated profitability dashboard, this project directly solves Blue Tent Burgers and Shakes' immediate day-to-day operational bottlenecks while building the exact digital foundation required for future scaling and franchising.
