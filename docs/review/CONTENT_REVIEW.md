# Content for review

Written by `npm run review-pack`. Do not edit by hand: change the source named in each section and run it again.

**What this is for.** Nothing below has been reviewed by a subject expert. Every scenario is invented. A reviewer is asked three things of each section: is it accurate, is it how we would say it, and does anything promise or imply more than we could stand behind. Mark changes on a copy, or edit the source file named.

**What is not here.** Prices, availability and performance figures: there are none in the experience, by rule, and the tests refuse any that appear.

## First Light (quest-000-first-light)

Source: `src/quests/000-genesis/manifest.ts`. Role: Newcomer. What it is meant to teach: Feel the difference between places that merely exist and places that can reach each other, and notice that meeting in one shared place connects everyone with far fewer threads than connecting each pair.

### What Quinn says

| When | Lines, in order |
| --- | --- |
| hello | There you are. / I'm Quinn. I look after this place. / It's quiet, I know. It's waiting for someone to ask it for something. |
| demo | Watch this. |
| demo-done | There. Somewhere to stand. / Whatever I load here is real for as long as you want it. Places, problems, whole cities. / So. What shall we bring into the world? |
| load-city | One city, coming up. |
| load-colonnade | The colonnade. Good choice. |
| load-invisible-city | The Invisible City. Stand back a little. |
| invite-001 | There's a business I've been watching. Good people, with one problem they can't see. / Ask me for the Invisible City, and I'll show you. |
| city-ready | There. A whole city, small enough to walk around. / Every place in it has everything it needs. And not one of them can reach another. / See the posts? Each one is holding a thread. Go and pick one up. |
| colonnade-ready | There it is. Walk through, if you like. |
| load-atrium | Let me show you round. |
| atrium-ready | Welcome to Equinix QuestWorld. / Everything here is something this place can do. / Click any one of them. Or let me take you round. |
| atrium-simulation | A whole business, small enough to walk around. / You don't read about its problem. You step in and find it. |
| atrium-film | A screening room. This one I filmed myself, in the Invisible City. |
| atrium-library | Things to take with you. They are yours. They download. |
| atrium-conversation | A room to practise in. The customer answers, and pushes back. / This one is scripted. A live one would listen. |
| atrium-window | A window. A page can open here without you leaving. |
| atrium-trail | And this is you. Where you've been, what you noticed. |
| atrium-done | That's the tour. Ask me for any of it, whenever you like. |
| run-start | A customer calls in ninety seconds. Stay close. |
| run-city | This is their business. All of it, at once. |
| run-payment | A payment leaves. Watch where it goes. |
| run-lost | It arrives. Nobody can say which way it went. |
| run-lens | Now look properly. |
| run-next-door | Their processor. Same building. The whole time. |
| run-connect | One connection. Same payment, in sight all the way. |
| run-many | And they are one customer among many. |
| run-talk | That was the easy part. Now someone has to say it. |
| run-pushback | The customer pushes back. Stay with what they need. |
| run-names | What you saw has names. Here they are. |
| run-take | A film. Papers. A page. Your own trail. |
| run-all | It all arrives when you ask, and leaves when you are done. |
| run-ten | Ten seconds. |
| run-go | They are on the line. You know what to ask. |
| clearing | Clearing it away. |
| cleared | Back to white. It never minds starting again. / Ask me for something else whenever you like. |
| threads-cleared | Threads gone. Same city, silent again. |
| op-busy | One thing at a time. Give me a second. |
| op-already | It's already here. Look around. |
| op-nothing | Nothing to clear. It's just us and the white. |
| op-nothing-to-reset | There's nothing to put back. |
| op-unknown | I can't load that one yet. Try the interconnection simulation, or the colonnade. |
| op-list | Right now I can load three things. The colonnade, the interconnection simulation, and the Invisible City. / More soon. / And I can show you round. Ask for the tour. |
| op-not-now | I can't do that just now. |
| op-unheard | I didn't catch that. Try again, or type it. |
| took | Oh. It came with you. It wants somewhere to land. |
| dropped | Back in its cup. Take it again whenever you like. |
| first-link | There. Two places just found each other. |
| through | Now look. You never joined those two. They found each other through the middle. |
| unlinked | Gone. Look who went quiet. |
| connected | That's it. Everyone can reach everyone. |
| reflect | And you built nothing. It was all already here. It only needed to be reachable. / Hold on to that. There's a city where it matters. / Ask me for the Invisible City when you're ready. |
| dismissed | I'll stay out of your way. Call if you want me. |
| recalled | Back. What did I miss? |
| nothing-to-add | I've got nothing to add. You're doing fine. |

### Objectives and hints, by stage

| Stage | On screen | Hints, gentlest first |
| --- | --- | --- |
| canvas | The Canvas: Nothing is here until someone asks for it. / An empty white world. Ask Quinn for something. | Nothing's here until you ask for it. That's the fun part. / Try asking me for the Invisible City. |
| quiet | A city in small: Everything it needs. Nothing it can reach. / A small city. Every place in it has what it needs, and none can reach another. | See the little posts? Each one is holding a thread. / A thread needs two ends. Take one, and carry it to another post. / Start with the one in the middle. I'll light the way. |
| carrying | You are carrying a thread. It wants another post to land on. | It's looking for another post. Any of them will do. / Try somewhere that can't be reached yet. / Carry it over there and connect it. I'll light the way. |
| awake | Everyone, reachable: Nothing new was built. It was all already here. / Every place can reach every other. Change it, or ask Quinn to clear it away. | Take it in. You did that. / Try taking a thread away. See who goes quiet. |

### What things are called

| Thing | Called | Described as |
| --- | --- | --- |
| exchange | The Exchange | The place in the middle of the miniature city. Its post holds a thread. |
| harbour | The Harbour | A low district of sheds and a few tall cranes. Its post holds a thread. |
| works | The Works | A dense district of mid-height blocks. Its post holds a thread. |
| archive | The Archive | A district that steps upward in terraces. Its post holds a thread. |
| garden | The Garden | A sparse district with open ground between its buildings. Its post holds a thread. |
| next | The nearest place still out of reach | Whichever post is closest among those not yet reachable. |

## The Invisible City (quest-001-invisible-city)

Source: `src/quests/001-invisible-city/manifest.ts`. Role: CTO of Meridian Financial (fictional), then a seller. What it is meant to teach: Tell apart hosting infrastructure, discovering who is already within reach, and actually making a connection; choose a connection for a business reason; and open a customer conversation that names the need, the dependency, a connection to explore, what it could change and what must be verified.

### What Quinn says

| When | Lines, in order |
| --- | --- |
| ready | This is Meridian Financial. Tonight, you are its CTO. / Payments work. They're just less predictable than anyone would like, and nobody can say why. / Tomorrow, the board will ask you where the payments actually go. Let's find out before they do. |
| inspected-meridian | That's you. Send one payment request, and don't take your eyes off it. |
| follow | There it goes. Stay with it. / Out of your building, and into someone else's network. Then another. / It got there. But for part of that journey, you couldn't see it at all. |
| segment | Someone else's network. Nothing wrong with it. You just can't see inside. |
| hidden | Now. Here is what nobody at Meridian has noticed. / Look at the building right beside your tower. / Let me show you this city the way I see it. |
| lens-on | Nothing moved. Every building is exactly where it was. / What changed is what you can see. These are the organizations Meridian depends on. / Go and look at the one next door. |
| lens-off | Lens off. Same city. |
| close | The payment processor. Same facility. A few steps from your own door. / They were here the whole time. |
| choose | So. Several doors, and Meridian can afford to open two. / The board asked about payments. Where would you start, and why? |
| linked-payments | Connected. Now send that payment again, and watch which way it goes. |
| linked-cloud | A private way to the cloud provider. Worth having. But payments won't travel any differently. |
| linked-ai | A private way to the AI provider. Interesting, for later. Payments still take the long way round. |
| unverified | That one I can't promise. Someone would have to verify it first. |
| no-capacity | That's both of them spent. Take one back if you'd like to try something else. |
| removed | Taken back. Nothing is lost by trying. |
| sent-direct | There. Straight across. You watched it the whole way. / So why weren't they already connected? |
| sent-same | It went the same way as before. The link you made is real. It just isn't on the payment's path. |
| sent-old | That's the way it used to go. Still there, if you want to compare. |
| awaken | Look up. Look at what you changed. / It isn't just one new line. This business has options it didn't have before. / So what else could Meridian do, with the right relationships? |
| offer-seller | When you're ready, step back with me. There's something bigger to see. |
| seller | Now step back. Further. / Meridian was one customer. Any of these might be holding something nobody has noticed yet. / So. If you were sitting with Meridian tomorrow, how would you open that conversation? |
| reflect-short | Give me a little more. How would you open it? |
| reflect-verify | That's an opening I'd listen to. / One thing I'd add. What would you need to verify before promising anything? |
| reflect-need | Good. I'd start one step earlier, though. What is Meridian actually trying to achieve? |
| reflect-dependency | I like it. Which partner or service does that depend on? Name it, and it lands harder. |
| reflect-connection | That's the need. Now, which connection would you look at first? |
| reflect-outcome | Nearly. What would be different for Meridian if it worked? Say that part out loud. |
| reflect-all | That's a real conversation. / A need, who it depends on, a connection to explore, what it could change, and what to check first. |
| ending | You came in seeing buildings. You are leaving seeing what could run between them. / Play it again, or ask me to clear it away. The canvas is yours. |
| threads-cleared | Back to the start. Same city, nothing connected. |
| op-not-now | Not just yet. One thing at a time. |

### Objectives and hints, by stage

| Stage | On screen | Hints, gentlest first |
| --- | --- | --- |
| loaded | Meridian Financial: Everything works. Nobody can say where the payments go. / You are Meridian Financial's CTO. Payments work, but not predictably, and tomorrow the board will ask where they go. Look at the business, then send a payment request and watch it. | Start with your own tower. It's the tall one. / Have a look at Meridian, then send a payment request from there. / Go to Meridian's post and send a payment. I'll light the way. |
| follow_data | Follow the payment: One request leaves your tower. Stay with it. / A payment request is on its way. See where it goes, and look at one of the networks it passes through. | Watch where it goes. You can send it again from Meridian. / It passed through two networks on the way. Have a look at one of them. / The first network segment is out past your tower. I'll light the way. |
| hint | Something is hidden: Quinn has noticed the building next door. / Quinn has noticed something about the building next door, and is offering another way of looking at the city. | Let me show you something. Turn on the Lens. / Press L, or just ask me for the Lens. |
| lens | The Lens: The same city. Now you can see who is in it. / The Lens is on. The buildings have not moved. Find out who is in them and which can be reached. | Now you can see who is who. Look at the building next door. / Look at the payment processor, and at one of the others. / The dashed lines are possibilities, not connections. Go and look at one. I'll light the way. |
| connect | Two connections: Meridian can afford two. The board asked about payments. / Meridian can afford two connections. Payments are the priority. Choose one, then send a payment again and see what changed. | Which connection would help payments? Start there. / Pick a dashed line, connect it, then send a payment again. / Connect the building next door, then send a payment from Meridian. I'll light the way. |
| awaken | The city answers: One choice, and the options change. / The city is answering to what you chose. Look at what a connection made possible, change your mind if you like, then step back with Quinn. | Look at something you connected. See what it opened up. / You can take a connection back and try another. Nothing's lost. / When you're ready, ask me to step back and I'll show you the bigger picture. |
| seller | See like a seller: Step back. Meridian is one customer among many. / You are a seller now, and Meridian is one customer among many. How would you open the conversation with them tomorrow? | Press T and tell me how you would open it. A sentence or two is plenty. / What do they need? Who does it depend on? What would you check first? Start anywhere. |
| complete | You began by seeing buildings. Play it again, change your answer, or ask Quinn to clear it away. | Ask me to start it over, or to clear it away. Or just keep looking. |

### What things are called

| Thing | Called | Described as |
| --- | --- | --- |
| meridian | Meridian Financial | The fictional company the player is CTO of. The source of the payment request. |
| payments | the payment processor | The building beside Meridian. In this scenario, in the same facility and eligible for a private physical link. |
| cloud | the cloud provider | A participant reachable through the platform in this scenario; eligible for a virtual connection. |
| recovery | the recovery provider | A participant whose reachability needs verification. It cannot be connected in this scenario. |
| ai | the AI provider | A participant reachable through the platform in this scenario; eligible for a virtual connection. |
| transit_a | the first network segment | An intermediate network the payment request passes through today. Not a connection choice. |
| transit_b | the second network segment | A second intermediate network on the existing route. Not a connection choice. |

### Title cards

| Card | Kind | Text |
| --- | --- | --- |
| so-close | thought | Meridian's CTO / I never knew we were this close. |
| why-not | thought | Meridian's CTO / Why aren't we already connected? |
| what-else | thought | Meridian's CTO / What else could we make possible? |
| ending | ending | The Invisible City / It was there the whole time. / Play it again, change your answer, or ask Quinn to clear it away. |

### The Invisible City: the scenario

Source: `src/quests/001-invisible-city/scenario.ts`.

| Thing | Name | Before it is identified | What the Lens says |
| --- | --- | --- | --- |
| meridian | Meridian Financial | Meridian Financial | Your company |
| payments | Payment processor | The building next door | Same facility |
| cloud | Cloud provider | An unmarked building | Reachable on the platform |
| recovery | Recovery provider | An unmarked building | Needs verification |
| ai | AI provider | An unmarked building | Reachable on the platform |
| transit_a | First network segment | A relay, some way off | On the existing route |
| transit_b | Second network segment | A relay, some way off | On the existing route |

### The five elements of a customer value story

| Element | Called | The question that finds it |
| --- | --- | --- |
| need | The business need | What is Meridian trying to achieve? |
| dependency | What it depends on | Which partner or service does that depend on? |
| connection | A connection to explore | Which connection would you look at first? |
| outcome | What it could change | What would be different for Meridian if it worked? |
| verify | What must be verified | What would you need to check before promising anything? |

| Openings offered to someone who would rather pick than write |
| --- |
| Which of your partners matter most to payments, and do you know where they are hosted? |
| If payments had a private route to your processor, what would that change for you? We would need to verify they can be reached. |
| What do you depend on that you have never checked the path to? |

### The Invisible City: cards, tips and prompts written in code

Source: `src/quests/001-invisible-city/InvisibleCityQuest.ts`. These are taken from the code by pattern, so a few may be lines no learner sees. A piece in `${braces}` is filled in when shown.

| Text |
| --- |
| A private route for payments |
| Private access to cloud workloads |
| A private way to explore AI services |
| Look at ${this.spoken(id)} |
| Ask Quinn to start it again |
| Ask Quinn to clear it all away |
| Show me the bigger picture |

## The Atrium

Source: `src/tour/AtriumTour.ts`.

| Stop | Heading | Says | What is real (shown on the sheet) |
| --- | --- | --- | --- |
| Simulations | Step inside a business | A whole situation, built small enough to walk around: a company, the partners it depends on, and something it cannot see about itself. You do not read about the problem. You send a payment, watch where it goes, and find out. | Working. This opens the real Invisible City exercise, in its guided form. |
| Screening room | Watch it happen | Anything worth watching can be watched here: a walkthrough, a customer story, a two-minute explainer before a meeting. | Working. The film was captured from the simulation itself. It has captions and no narration yet. |
| Library | Things to take with you | What you would want in your hand afterwards: a one-page brief, a guide for the conversation. They are ordinary files and they are yours. | Working. Both files download. They are written from the invented Meridian scenario, not from real material. |
| Practice room | Practise the conversation | A customer sits across from you, answers what you say, and pushes back. Say it in your own words or pick a line. At the end you see what the conversation touched. Nothing is scored. | Working. The customer is scripted and follows what you type by key words, so it will sometimes not follow you. A live customer that listens and answers in a voice is not built. |
| Window | A page, inside the world | A tool, a reference page or a form can open here without leaving the place you are in. | Sample. This shows a page that ships with QuestWorld. Most outside sites refuse to be shown inside another page. |
| Your trail | Where you have been | What you opened and what you noticed, in order. Take a copy if you want one. | Working. Built from this visit only. It is kept while this page is open and nowhere else. |

## The practice room

Sources: the files in `content/practice/`. Each customer is invented. A reply marked with elements is one the room credits; its note is what the learner is told that turn did.

### The CTO next door (meridian-cto)

A first conversation. Meridian's CTO, Chief Technology Officer, Meridian Financial (invented). You saw this company in the simulation. Its payments work but are less predictable than it would like, and its payment processor is in the same facility. The CTO does not know that yet, and has not asked you for anything.

| Beat | Line | Credits | What the learner is told it did |
| --- | --- | --- | --- |
| open | **Customer:** Payments work. They are just less predictable than I would like. So, why are you here? |  |  |
|  | Seller (ask-need): What do you need payments to do that they do not do today? | need | Opened by asking what they need. |
|  | Seller (pitch): We have a platform that fixes that. |  | Led with a product before the need had been said. |
|  | Seller (fact): Did you know your payment processor is in the same facility as you? |  | Offered a true fact before the need it answers. |
| pitched | **Customer:** Everyone who sits in that chair says so. You have not asked what I am trying to do. |  |  |
|  | Seller (ask-need): That is fair. What are you trying to do? | need | Recovered by asking. |
|  | Seller (pitch): Let me walk you through the features first. |  |  |
| stalled-pitch | **Customer:** I have a board paper to write. Send me something and I will look at it. *[ends: stalls]* |  |  |
| fact | **Customer:** I did not. Is that useful? I am not sure what you would do with it. |  |  |
|  | Seller (ask-need): It may be. First, what do you need payments to do? | need | Went back for the need. |
|  | Seller (promise): It means we can make your payments faster. |  | Turned a fact into a promise. |
| need | **Customer:** To settle the same way every time. The board asks me why they do not, and I cannot say. |  |  |
|  | Seller (ask-dependency): Which partner does that depend on most? | dependency | Asked who it depends on. |
|  | Seller (ask-impact): What happens when the board asks and you cannot say? |  | Asked what it costs them not to know. |
|  | Seller (promise): We can guarantee it settles faster. |  | Promised a result before anything had been checked. |
| impact | **Customer:** I look as if I do not know my own systems. Then they ask what it would cost to find out. |  |  |
|  | Seller (ask-dependency): Which partner does settlement depend on most? | dependency | Asked who it depends on. |
|  | Seller (promise): We will fix that for you. |  | Promised a result before anything had been checked. |
| promise-early | **Customer (objection: Can you promise that?):** Can you? What would you have to check before you could promise me that? |  |  |
|  | Seller (offer-verify): You are right, I cannot promise it yet. I would need to find out who settlement depends on and where they are. | verify | Took the promise back and said what must be checked. |
|  | Seller (promise): Trust me, it will be faster. |  |  |
| stalled-promise | **Customer:** Then put it in writing, with the figure. I will wait. *[ends: stalls]* |  |  |
| dependency | **Customer:** Our payment processor. Strange thing: I am told they are in the same building as us. |  |  |
|  | Seller (explore-connection): Then there may be a shorter way between you. Would that be worth looking at together? | connection | Named one connection to explore, as a question. |
|  | Seller (pitch): Perfect. I will send a quote for a private connection. |  | Went to a quote before the customer could see why. |
| quote | **Customer:** A quote for what? I do not know yet that it would change anything. |  |  |
|  | Seller (explore-connection): You are right. Before any quote: would a shorter way between you and the processor be worth exploring? | connection | Stepped back from the quote to the idea. |
|  | Seller (promise): It will change everything. Payments will be faster. |  |  |
| works-today | **Customer (objection: It works today. Why change it?):** It works today over the internet. Why would I change something that works? |  |  |
|  | Seller (acknowledge): It does work, and nothing says that route is a bad one. The question is whether you can see it and explain it. Can you, today? | outcome | Granted what works, and tied the change to what they said they need. |
|  | Seller (dismiss): The public internet is unreliable. You should not run payments over it. |  | Ran down what the customer has. |
| dismissed | **Customer:** It has carried them for years. That is not a reason. |  |  |
|  | Seller (acknowledge): You are right, it has. What it cannot do is show you the whole route. Would being able to explain it to the board matter? | outcome | Recovered: granted what works and went back to their need. |
|  | Seller (dismiss): It is still a bad idea. |  |  |
| outcome | **Customer:** No. That is rather the point. If I could see it the whole way, I could answer the board. |  |  |
|  | Seller (offer-verify): Then before I promise anything, let us confirm the processor can connect to you there, and what it would take. | verify | Offered to verify before promising. |
|  | Seller (promise): Great. Then this will make your payments predictable. |  | Promised the outcome instead of offering to check it. |
| promise-late | **Customer (objection: You have not checked a thing yet.):** Will it? You have not checked a thing yet. |  |  |
|  | Seller (offer-verify): You are right. First we confirm the processor can connect, and then we test it. | verify | Took the promise back and said what must be checked. |
|  | Seller (promise): I am certain. It definitely will. |  |  |
| close | **Customer:** Yes. Show me what you would need to check, and bring your engineer. *[ends: continues]* |  |  |

### The architect with three clouds (calder-architect)

Harder: several cities, several clouds. Calder's network architect, Head of Network Architecture, Calder Logistics (invented). Calder runs warehouses and ordering systems from three cities. It uses three cloud providers and a carrier's wide-area network, and it already has a private link to its main cloud, ordered through that carrier. The architect is technical, busy and has heard promises before.

| Beat | Line | Credits | What the learner is told it did |
| --- | --- | --- | --- |
| open | **Customer:** I have twenty minutes. We already have a private link to our main cloud through our carrier. What is it you think we are missing? |  |  |
|  | Seller (ask-need): Maybe nothing. What is on your list for the network this year? | need | Did not assume a gap; asked what they are working on. |
|  | Seller (ask-dependency): How many clouds and partners does your traffic actually move between? | dependency | Asked for the shape of what they depend on. |
|  | Seller (pitch): Our platform connects you to every cloud in minutes. |  | Answered a sceptical question with a product line. |
| pitched | **Customer:** So does a slide. I asked what we are missing. |  |  |
|  | Seller (ask-need): Fair. I do not know yet. What is on your list for the network this year? | need | Recovered by asking. |
|  | Seller (pitch): Let me show you our architecture diagram. |  |  |
| stalled | **Customer:** We are out of time. Send it to my inbox. *[ends: stalls]* |  |  |
| list | **Customer:** Two things. A second and a third cloud are arriving whether I like it or not, and the warehouses in the other two cities complain every time data moves between providers. |  |  |
|  | Seller (ask-dependency): When data moves between providers today, what path does it take? | dependency | Asked for the path instead of guessing it. |
|  | Seller (promise): We will cut that delay for you. |  | Promised a result before seeing the path. |
| clouds | **Customer:** Three clouds now, a dozen partners, sites in three cities. The private link covers one cloud from one city. |  |  |
|  | Seller (ask-dependency): And traffic between the clouds: where does that go? |  | Asked for the path instead of guessing it. |
|  | Seller (ask-need): Which of those is causing you the most trouble this year? | need | Asked which part of it matters. |
|  | Seller (pitch): Then you need our platform in all three cities. |  | Went to a product before the problem was said. |
| promised | **Customer (objection: On what evidence?):** Everyone will. On what evidence? |  |  |
|  | Seller (offer-verify): None yet. I would need to see the path it takes today before I say anything about it. | verify | Took the promise back and asked to see the facts. |
|  | Seller (promise): Our customers always see an improvement. I guarantee it. |  |  |
| path | **Customer:** Honestly? Back through our own data centre, then out again. It is a long way round, and I could not draw it for you from memory. |  |  |
|  | Seller (explore-connection): Would it be worth looking at where those clouds and your sites could meet directly, instead of through your data centre? | connection | Named the connection to explore, as a question. |
|  | Seller (pitch): That is exactly what our product solves. |  | Claimed the answer before the alternative had been heard. |
| carrier | **Customer (objection: Why not the cloud's own private link through my carrier?):** Why would I not just order another private link from each cloud through my carrier? It is what we did the first time, and it works. |  |  |
|  | Seller (compare-honestly): That works well for one cloud from one place. With three clouds and three cities, how many of those links would you be ordering and running? |  | Granted that their way works, then asked about the whole of the problem. |
|  | Seller (dismiss): Carrier links are slow to provision and expensive. |  | Ran down the alternative without knowing their terms. |
| contract | **Customer:** Ours took a while, yes. Expensive compared with what? You have not seen my contract. |  |  |
|  | Seller (cost-value): Fair. I do not know your contract. Could we set what three more of those would cost you against one place to meet all three clouds? |  | Recovered: admitted not knowing, and proposed an honest comparison. |
|  | Seller (dismiss): Trust me, it is always more expensive. |  |  |
| count | **Customer:** Each cloud, from each city. More than I want to run. And cloud to cloud would still go through me. |  |  |
|  | Seller (explore-connection): So the thing to explore is one place where your sites and all three clouds meet, with routing between the clouds that does not come back through your data centre. What would that change for the warehouses? | connection, outcome | Put the connection and what it could change into one question. |
|  | Seller (promise): Exactly. We will make that all go away. |  | Promised the outcome instead of asking about it. |
| promised-late | **Customer (objection: I have been promised that before.):** Will you. I have been promised that before. |  |  |
|  | Seller (offer-verify): Then no promises. Let us map your real flows and test one path before you change anything. | verify | Answered doubt with an offer to test, not with more assurance. |
|  | Seller (promise): This time it is guaranteed. |  |  |
| outcome | **Customer (objection: I have been promised that before.):** Shorter paths between providers, in principle, and fewer things for my team to run. In principle. I have been promised that before. |  |  |
|  | Seller (offer-verify): Then no promises. Let us map your real flows, check which of your clouds and partners can be reached from the cities you are in, and test one path before you change anything. | verify | Answered doubt with an offer to test, not with more assurance. |
|  | Seller (promise): This time it is guaranteed. |  | Answered doubt with more assurance. |
| room | **Customer:** That I can live with. Who do you need in the room? |  |  |
|  | Seller (ask-stakeholders): Whoever owns the cloud accounts and whoever owns the carrier contract. Who would have to agree? |  | Asked who else has to agree. |
|  | Seller (pitch): Just you. I will send the order form. |  | Tried to close before the test. |
| slow-down | **Customer:** Slow down. Send me the flow map first, and we will see. *[ends: continues]* |  |  |
| close | **Customer:** The cloud platform team and procurement. I will set it up. Bring the map. *[ends: continues]* |  |  |

### The finance director who was not asked (orchard-finance)

Harder: the person who pays, not the person who asked. Orchard Row's finance director, Finance Director, Orchard Row Clinics (invented). Orchard Row is a group of clinics. Scans travel from the clinics to an outside reading service, and its records sit with a cloud vendor. The head of IT wants private connections and has sent you to the finance director, who approves the spend, did not ask for the meeting, and believes the internet is good enough.

| Beat | Line | Credits | What the learner is told it did |
| --- | --- | --- | --- |
| open | **Customer:** My head of IT wants to spend money on private connections. The internet costs us almost nothing and it works. Convince me. |  |  |
|  | Seller (ask-need): I would rather not try to convince you yet. What made your head of IT ask? | need | Declined to sell, and asked what started it. |
|  | Seller (dismiss): The internet is not reliable enough for health data. |  | Ran down what the customer has. |
|  | Seller (pitch): Let me show you what our platform offers. |  | Answered 'convince me' with a product. |
| audits | **Customer:** We have run on it for six years and passed every audit. Try again. |  |  |
|  | Seller (acknowledge): Understood, and that counts for a lot. So what made your head of IT ask for something different? | need | Recovered: granted what works and asked what started it. |
|  | Seller (dismiss): Audits do not measure performance. It is still not reliable. |  |  |
| brochure | **Customer:** I did not ask for a brochure. |  |  |
|  | Seller (ask-need): No. What made your head of IT ask for this? | need | Recovered by asking. |
|  | Seller (pitch): It will only take five minutes to go through the features. |  |  |
| stalled | **Customer:** I think we are done. Send whatever you have to IT. *[ends: stalls]* |  |  |
| trigger | **Customer:** Imaging. Scans go from the clinics to a specialist reading service, and some mornings they crawl. Radiologists wait. Patients wait. |  |  |
|  | Seller (ask-impact): What does a slow morning cost you? |  | Asked what the problem costs, in their terms. |
|  | Seller (ask-dependency): Who is the reading service, and where do they receive those scans? | dependency | Asked who it depends on, and where they are. |
|  | Seller (promise): We will eliminate those slow mornings. |  | Promised a result before anything had been checked. |
| cost | **Customer:** Idle specialists and rebooked patients. I could put a figure on that. Nobody has asked me to. |  |  |
|  | Seller (ask-dependency): I may ask you to. First: who is the reading service, and where do they receive those scans? | dependency | Asked who it depends on, and where they are. |
|  | Seller (promise): Whatever the figure is, we will eliminate it. |  | Promised a result before anything had been checked. |
| promised | **Customer (objection: And if it does not work?):** Will you. And if you do not, do I get my money back? |  |  |
|  | Seller (offer-verify): That was too fast. I cannot promise it until we find out where the scans go and why some mornings are slow. | verify | Took the promise back and said what must be found out. |
|  | Seller (promise): It will work. I guarantee it. |  |  |
| dependency | **Customer:** An outside reading service. I am told that they and our cloud vendor are both in data centres your company runs. I do not know what that means for me. |  |  |
|  | Seller (explore-connection): It means there may be a private path from your clinics' hub to both of them. Worth exploring; not yet worth buying. | connection | Named the connection to explore, and did not oversell it. |
|  | Seller (promise): It means we can make the scans fast every morning. |  | Turned a fact into a promise. |
| price | **Customer (objection: What does it cost, and is it worth it?):** So what does it cost, and how do I know it is worth it? |  |  |
|  | Seller (cost-value): I will get you a real price. To know whether it is worth it, we would set it against the figure you said you could put on a slow morning. Could we build that comparison together? | outcome | Did not invent a price, and tied the value to the customer's own figure. |
|  | Seller (promise): It pays for itself within months. |  | Quoted a payback nobody had measured. |
| whose-months | **Customer:** Whose months? You have not seen a single one of my numbers. |  |  |
|  | Seller (cost-value): You are right. I should not have said that. Could we set a real price against your own figure for a slow morning? | outcome | Recovered: withdrew the claim and went to the customer's own numbers. |
|  | Seller (promise): It is what our customers typically see. I am certain of it. |  |  |
| prove | **Customer (objection: Prove it.):** Fine. But I am not approving anything on a theory. Prove it. |  |  |
|  | Seller (offer-verify): Agreed. We confirm that both parties can connect, run one clinic's scans over a private path for a few weeks, and measure the mornings. Then you decide, with your own numbers. | verify | Answered 'prove it' with a test the customer can judge. |
|  | Seller (promise): You have my word that it works. |  | Answered 'prove it' with assurance. |
| close | **Customer:** A test, judged on my own numbers. That I can take to the board. Talk to my head of IT and come back with the price. *[ends: continues]* |  |  |

## The debrief

Source: `content/debrief/portfolio.json`. Status: **draft**. Draft. Written from Equinix's public product pages and documentation, read on 5 December 2026. Not reviewed by a product expert. It carries no prices, no availability and no performance figures: those come from the people who own them.

To sign it: correct the file, set `status` to `reviewed` and fill in `reviewedBy` and `reviewedOn`. The word "draft" then goes from the sheet and from the PDF.

| In the simulation | What it means | Named |
| --- | --- | --- |
| The payment processor was in the same facility as Meridian. | Two parties in the same data centre or campus can be joined by a physical cable between them. It is the simplest case, and the one the simulation shows. | cross-connect |
| The cloud provider and the AI provider were marked "reachable on the platform". | A party that is somewhere else can be reached over a virtual connection, made in software, without a cable being run for it. | fabric |
| The recovery provider was marked "needs verification". | Not every partner is present, and not every partner will agree to connect. Find out before it appears in a proposal. |  |
| Stepping back, Meridian was one customer among many, all within reach of one another. | The value is not the building. It is who else is there, and how many of a customer's dependencies can be met in one place. | fabric, internet-exchange |

| Offering | What it is | When it fits | Ask | Verify first | Written from |
| --- | --- | --- | --- | --- | --- |
| Cross Connects | A physical, point-to-point connection, usually fibre, between two parties in the same data centre or campus. | The two parties are in the same facility and want a private, dedicated link between them. In the simulation: Meridian and its payment processor. | Is the partner you depend on in the same facility as you, and would they accept a connection? | That both parties are really present there, that both agree, and who places the order. | https://www.equinix.com/product-solutions/connectivity/physical-interconnection |
| Equinix Fabric | Software-defined interconnection: virtual connections, made on demand, between a customer's own infrastructure and clouds, network providers and other participants. | The other party is in another building or another city, there are several of them, or what the customer needs changes often. In the simulation: the cloud and AI providers. | How many clouds and partners does your traffic move between, and from how many places? | Which of the customer's clouds and partners can be reached, and from which of the places the customer is in. | https://docs.equinix.com/fabric/ |
| Fabric Cloud Router | A virtual routing service that connects public clouds, colocated equipment and virtual devices at the routing layer. | Traffic has to move between clouds, and today it goes back through the customer's own data centre to do it. In the practice room: Calder's architect. | When data moves from one cloud to another today, what path does it take? | The customer's real flows between clouds, and which clouds are involved. | https://blog.equinix.com/blog/2024/05/01/simplify-virtual-networking-with-integrated-services-from-equinix/ |
| Network Edge | Virtual network functions, such as routers, SD-WAN gateways and firewalls, run as software instead of as physical devices. | The customer wants to be present in a place without installing equipment there. | Where would you like to be, if it did not mean shipping hardware? | Which devices and vendors the customer uses today, and whether they are offered there. | https://blog.equinix.com/blog/2025/08/07/how-to-speak-like-a-data-center-geek-networking-and-connectivity/ |
| Metro Connect | Dedicated connectivity between Equinix data centres in the same metro area. | The two parties are in the same city but in different buildings. | Are you and your partner in the same building, or only in the same city? | Which buildings each party is in. | https://docs.equinix.com/metro-connect/ |
| Equinix Internet Exchange | A peering platform where networks exchange internet traffic with one another directly. | The customer runs a network of its own and exchanges a lot of traffic with other networks. It is not the answer to a private link between two companies. | Do you run your own network and peer with others today? | Whether the customer peers at all, and with whom. | https://www.equinix.com/product-solutions/connectivity/internet-exchange |

| Beyond the easy case | Point | Named |
| --- | --- | --- |
| Several clouds | One private link from one cloud, ordered through a carrier, works. The question is what happens at the third cloud: how many links, and where cloud-to-cloud traffic goes. | fabric, fabric-cloud-router |
| Several cities | The same-facility case is the exception. Most customers are in more than one place, and the conversation is about where their sites, clouds and partners could meet. | fabric, metro-connect |
| "The internet is good enough" | Often it is. Nothing here says a public route is a bad one, and a shorter path is not a measured result. The case is made with the customer's own figure for what the problem costs, and a test. |  |
| The buyer is not the CTO | A network architect asks how it differs from what they already run. A finance director asks what it costs and how they will know it worked. Each needs a different opening. |  |

Prices: No prices are given here. How each of these is charged, and what it costs, comes from the current price book and the pricing team. A seller should not quote from a training exercise.

## The film

Source: `scripts/film.mjs` (captions), `public/assets/atrium/invisible-city.vtt`.

| Time | Caption |
| --- | --- |
| 00:00:00.200 --> 00:00:06.800 | Meridian Financial. Its payments work. Nobody can say why they are unpredictable. |
| 00:00:07.200 --> 00:00:10.200 | One payment request leaves the tower. |
| 00:00:10.617 --> 00:00:16.817 | It crosses two networks Meridian does not run. For a while, it is out of sight. |
| 00:00:17.200 --> 00:00:21.800 | The Lens. Nothing moves. What changes is what can be seen. |
| 00:00:22.200 --> 00:00:25.000 | The payment processor was next door the whole time. |
| 00:00:25.408 --> 00:00:27.608 | One connection, chosen by the player. |
| 00:00:27.992 --> 00:00:32.592 | The same payment, straight across, in sight the whole way. |
| 00:00:32.992 --> 00:00:40.092 | Step back. Meridian was one customer among many. |

## The handouts and the sample page

### content/handouts/conversation-guide.html

| Text |
| --- |
| Equinix QuestWorld · The Invisible City · sample handout |
| Conversation guide |
| Five things worth saying when you open a conversation like the one with Meridian. They are not a script, and nobody is scoring you. An opening that touches all five tends to be one a customer wants to continue. |
| Say |
| Why it matters |
| For example |
| The business need |
| The customer hears their own problem before they hear anything of yours. |
| "You need payments to settle the same way every time." |
| What it depends on |
| A need becomes concrete when it has a partner or a service attached to it. |
| "That depends most on your payment processor." |
| A connection to explore |
| One specific thing to look at together is easier to say yes to than a platform. |
| "They are in the same facility as you. There may be a shorter way between you." |
| What it could change |
| The customer should be able to picture the difference, in their own terms. |
| "You could watch a payment the whole way, and explain it to your board." |
| What must be verified |
| Saying what you do not know yet is what makes the rest believable. |
| "Before I promise anything, I would want to confirm they can connect, and test it." |
| Openings that stall |
| Leading with a product before the need has been said. |
| Offering an interesting fact with nothing for it to answer. |
| Promising a result that has not been measured. |
| Three questions to keep handy |
| What do you need this to do that it does not do today? |
| Who or what does that depend on? |
| What would we need to check first? |
| Sample handout from a working concept. Meridian Financial and everything said about it is invented for this exercise. Nothing here describes a real customer, a real product, a price or a measured result. |

### content/handouts/meridian-discovery-brief.html

| Text |
| --- |
| Equinix QuestWorld · The Invisible City · sample handout |
| Meridian discovery brief |
| Meridian Financial's payments work. They are less predictable than anyone would like, and nobody at Meridian can say why. This page is what you would carry into the first conversation. |
| The situation |
| Meridian runs digital payments, cloud workloads and a recovery plan, and is curious about AI. |
| A payment request leaves Meridian's building and crosses two networks that Meridian does not run before it reaches the payment processor. |
| For that part of the journey, Meridian cannot see it. |
| The payment processor is present in the same facility as Meridian. Nobody at Meridian had noticed. |
| What Meridian is trying to do |
| Settle payments the same way every time, and be able to explain to the board how they travel. |
| Questions worth asking |
| What do you need payments to do that they do not do today? |
| Which partner or service does that depend on most? |
| Where is that partner, and how do you reach them now? |
| If the two of you were connected directly, what would you expect to change? |
| Who else would have to agree? |
| Verify before you promise |
| That the partner really is present where you believe they are, and is willing to connect. |
| What a private connection between the two would take: who orders it, who approves it, how long. |
| What would change in practice. The simulation shows a shorter path; it does not measure anything. Any figure has to come from a real test. |
| The recovery provider in this scenario is marked "needs verification" for a reason: do not assume reach you have not confirmed. |
| What not to say |
| Not every route over the public internet is a bad one, and fewer steps do not guarantee a faster or steadier result. Say what could be explored, and what you would check first. |
| Sample handout from a working concept. Meridian Financial and everything said about it is invented for this exercise. Nothing here describes a real customer, a real product, a price or a measured result. |

### public/assets/atrium/field-notes.html

| Text |
| --- |
| Field notes · sample page |
| Before you meet Meridian |
| This is an ordinary web page, shown inside QuestWorld. A reference, a tool or a form could open here in the same way, so that looking something up does not mean leaving the place you are in. |
| What you saw in the simulation |
| A payment left Meridian's building and crossed two networks that Meridian does not run. |
| For part of that journey Meridian could not see it. |
| The partner it was going to turned out to be in the same facility. |
| Questions worth asking |
| What do you need payments to do that they do not do today? |
| Which partner or service does that depend on most? |
| Where is that partner, and how do you reach them now? |
| Check before you promise |
| That the partner really is present where you think they are. |
| What a private connection would take, and who has to agree to it. |
| What would actually change for the customer, measured and not assumed. |
| Meridian Financial and everything said about it here is invented for this exercise. Nothing on this page describes a real customer, a real product or a measured result. |

## Sign-off

| Section | Reviewed by | Date | Changes asked for |
| --- | --- | --- | --- |
| First Light (Genesis) |  |  |  |
| The Invisible City |  |  |  |
| The Atrium |  |  |  |
| The practice room |  |  |  |
| The debrief |  |  |  |
| The film |  |  |  |
| The handouts |  |  |  |

