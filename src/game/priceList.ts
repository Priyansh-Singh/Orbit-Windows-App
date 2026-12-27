// The price list Claude starts from: what everyday things take out of you, from 1 to 10. Your own prices go on top of it (`type/<id>` in the game's records).
// id | name | minutes of a normal sitting | points for that | how: "~" grows with the length, "=" stays the same, "!" can fill a whole day | why | words that match a title
export const GROUPS: Record<string, string> = {
'Getting ready': `
teeth|Brush your teeth|3|1|=|Quick and automatic|teeth;brush;floss
shower|Shower|15|2|=|Easy once you're in|shower;bath;take bath
hairwash|Wash and dry your hair|30|3|=|Longer than a shower, and your arms get tired|wash hair;hair wash;dry hair;oil hair;hair care
skincare|Skincare|10|1|=|A small habit|skincare;skin care;face wash;wash face;moisturiser;sunscreen;face mask
shave|Shave or trim|15|2|=|A bit of care and patience|shave;trim beard;beard
dress|Get dressed|10|1|=|Small, but it gets you going|get dressed;get ready;dress up;outfit;pick clothes
bedmake|Make the bed|3|1|=|Two minutes and it's done|make bed;make the bed
wakeup|Get up on time|5|3|=|The hardest minute of the day|wake up;get up;out of bed;wake;no snooze
bedtime|Be in bed on time|10|3|=|Putting the phone down is the hard part|bedtime;go to bed;in bed;sleep;lights out;sleep early
nails|Cut your nails|10|1|=|Quick, easy to forget|nail;cut nail
haircut|Get a haircut|45|3|=|Going out, waiting and small talk|haircut;barber;salon;hair appointment
meds|Take your medicine|2|1|=|Tiny, and it matters|medicine;meds;medication;tablet;vitamin;pill;supplement
water|Drink water|2|1|=|Tiny, and easy to forget|drink water;water bottle;hydrate;fill bottle
morning|Morning routine|30|3|=|Several small things in a row|morning routine
night|Night routine|20|2|=|Small things when you're already tired|night routine;evening routine;bedtime routine
packbag|Pack your bag|10|2|=|Thinking ahead for tomorrow|pack bag;pack my bag;bag for tomorrow;prepare bag;college bag;school bag
iron|Iron clothes|20|3|~|Dull and fiddly|iron;iron clothes;press clothes
`,
'Food': `
breakfast|Eat breakfast|15|1|=|A good start, not hard|breakfast
meal|Eat a proper meal|25|1|=|Looking after yourself|lunch;dinner;eat;supper;meal
tea|Make tea or coffee|5|1|=|A small break|tea;coffee;chai
quickfood|Make something quick|15|2|=|A few steps, then you eat|make sandwich;snack;egg;noodle;maggi;smoothie;toast;make breakfast;prepare breakfast
cook|Cook a meal|40|4|~|Many steps, and you stand the whole time|cook;make dinner;make lunch;prepare dinner;prepare lunch;recipe
mealprep|Meal prep for the week|90|6|~|Long, with a lot to keep track of|meal prep;batch cook;prep meal;cook for the week
bake|Bake something|60|4|~|Exact steps and a mess to clean|bake;baking;cake;cookie;bread
dishes|Do the dishes|15|3|~|Dull, and easy to put off|dish;wash dish;dishwasher;utensil;wash up;washing up
packlunch|Pack lunch|10|2|=|One more thing in a busy morning|pack lunch;tiffin;lunchbox;lunch box
mealplan|Plan your meals|15|2|=|Small decisions, one after another|meal plan;plan meal;menu for the week
groceries|Grocery shopping|45|4|~|Noise, choices and carrying|grocery;groceries;supermarket;buy food;buy vegetable;buy milk;sabzi
ordergroceries|Order groceries|10|1|=|A few taps|order grocery;order groceries;blinkit;zepto;instamart;order food
`,
'Home': `
tidy|Tidy up|15|3|~|Lots of tiny decisions|tidy;tidy up;tidy room;tidy desk;clean desk;clear desk;pick up room;put things away
cleanroom|Clean your room|45|5|~|Hard to start, and it takes a while|clean room;clean bedroom;clean my room
deepclean|Deep clean|120|8|~|Hours of it, on your feet|deep clean;clean the house;clean house;clean flat;clean apartment;spring clean
bathroom|Clean the bathroom|30|5|~|Nobody likes this one|clean bathroom;clean toilet;scrub bathroom;clean shower
kitchen|Clean the kitchen|25|4|~|More than it looks|clean kitchen;clean stove;wipe kitchen
vacuum|Vacuum, sweep or mop|20|3|~|Physical, but simple|vacuum;sweep;mop;floor;hoover;jhadu;pocha
dust|Dust and wipe|15|2|~|Easy, a little dull|dust;wipe;wipe surface
laundry|Do the laundry|15|3|=|Easy to start, easy to forget halfway|laundry;wash clothes;washing machine;load of washing;hang clothes
fold|Fold and put away clothes|20|3|~|The step everyone skips|fold;fold clothes;fold laundry;put away clothes;put laundry away
sheets|Change the bedsheets|15|3|=|A wrestle with the corners|bedsheet;bed sheet;change sheet;pillowcase;linen
trash|Take out the trash|5|1|=|Quick|trash;garbage;rubbish;bin;recycling;take out bin
declutter|Declutter|60|6|~|Every item is a decision|declutter;wardrobe;cupboard;closet;sort clothes;organise drawer;clear out;donate
fridge|Clean out the fridge|20|3|=|A bit unpleasant|clean fridge;fridge;defrost
plants|Water the plants|5|1|=|Quick and calm|water plant;plant;watering
garden|Gardening|45|4|~|Physical, but it feels good|garden;gardening;weed;mow lawn;repot
petfeed|Feed the pet|5|1|=|They won't let you forget|feed dog;feed cat;feed pet;feed fish;cat food;dog food;litter
dogwalk|Walk the dog|25|3|~|Out of the door, whatever the weather|walk dog;walk the dog;dog walk
petcare|Bathe or groom the pet|30|4|=|They don't always agree|bathe dog;groom;wash dog;brush dog;brush cat
vet|Take the pet to the vet|60|5|=|Travel, waiting and worry|vet
fix|Fix something at home|45|5|~|Finding out how is half the work|fix;repair;fix tap;change bulb;fix door
assemble|Put furniture together|90|6|~|Long, and full of instructions|assemble;furniture;put together;ikea
waitvisit|Wait in for someone|60|2|=|You can't really start anything else|plumber;electrician;technician;wait for delivery;maid;repairman;carpenter
moveday|Move house|480|8|!|Carrying, deciding and cleaning, all day|move house;moving day;move flat;shift house;shifting;move out;move in
`,
'Errands': `
errand|Run an errand|30|3|~|Getting out of the door is the hard part|errand;pick up;drop off;collect;go to shop;go to the store;hardware store
post|Post a parcel|25|3|=|Wrapping, addressing and a queue|post office;courier;parcel;ship package;send package
return|Return something|25|4|=|Easy to put off until it's too late|return order;return package;return shoes;return item;exchange;send back
pharmacy|Go to the pharmacy|20|2|=|Short trip|pharmacy;chemist;medical store;buy medicine;pick up medicine;get medicine;pick up prescription
bankvisit|Go to the bank|45|5|=|Queues, forms and waiting|go to bank;bank visit;visit bank;bank branch
fuel|Fill up the car or bike|15|1|=|On the way anyway|petrol;fuel;gas station;charge car
carwash|Wash the car or bike|30|3|~|Physical, but simple|wash car;wash bike;clean car;clean bike
carservice|Take the car or bike for a service|60|3|=|Mostly waiting|car service;bike service;mechanic;servicing;puncture;garage
print|Print or scan something|15|2|=|Printers never just work|print;print copy;photocopy;xerox;scan;printout
shopclothes|Shop for clothes|60|4|~|Crowds, choices and changing rooms|buy clothes;shop for clothes;buy shoes;shopping;mall
gift|Buy a gift|40|4|=|Deciding is the hard part|gift;buy present;buy a present;wrap gift;birthday present
orderonline|Order something online|10|1|=|A few taps|order;amazon;buy online;flipkart;order online
`,
'Admin and money': `
email|Answer emails|20|3|~|Many small decisions|email;emails;inbox;reply to email;check mail
hardemail|Write an email you've put off|15|4|=|Short, but you dread it|email professor;email teacher;email boss;email manager;difficult email;follow up email;email supervisor;email prof;email hr;important email
message|Reply to messages|10|2|=|Short, but it can hang over you|message;reply;text back;whatsapp;respond;text
call|Make a phone call|10|3|=|Starting it is the hard part|call;phone;ring;phone call
dreadcall|Make a call you dread|10|4|=|Takes ten minutes, but you dread it|call bank;call insurance;customer care;customer service;helpline;call landlord;call office;call college;call university;call doctor
form|Fill in a form|25|4|~|Boring, and it has to be right|form;fill form;fill out;registration;register;enrol;sign up
documents|Sort your documents|40|5|~|Dull, and each paper is a decision|document;paperwork;papers;file paper;certificate;sort paper
bill|Pay a bill|10|2|=|Quick, but easy to avoid|pay bill;bill;pay rent;rent;recharge;electricity;pay fee;fee;pay credit card;emi
budget|Go through your money|30|4|~|Not hard, but not nice to look at|budget;expense;finance;bank statement;money;savings;track spending;spending
tax|Do your taxes|120|8|~|Long, dull and easy to get wrong|tax;taxes;itr;tax return
insurance|Sort out insurance|45|5|~|Small print and waiting on hold|insurance;claim;policy
passport|Renew an ID or passport|60|6|~|Papers, photos and appointments|passport;licence renewal;renew licence;aadhaar;pan card;visa;apply visa;id card;voter
appointment|Book an appointment|10|3|=|One call or form, easy to put off|appointment;book dentist;book doctor;book haircut;book slot;schedule appointment
cancel|Cancel something you don't use|15|3|=|They make it hard on purpose|cancel subscription;cancel;unsubscribe from;refund
planday|Plan your day|10|2|=|Small, and it makes the rest easier|plan day;plan my day;plan tomorrow;plan the day;to do list;todo list
planweek|Plan your week|25|3|=|Thinking ahead takes focus|plan week;plan my week;plan the week;weekly plan
review|Look back on your week|20|2|=|A quiet look back|weekly review;review week;reflect;reflection;review goal
complaint|Make a complaint|30|5|=|You have to stand your ground|complain;complaint;dispute;raise ticket
landlord|Talk to your landlord|15|4|=|Easy to dread|landlord;message landlord;talk to landlord;flat owner;hostel warden;society office
application|Work on a big application|90|8|~|A lot of writing about yourself|college application;university application;masters application;scholarship;statement of purpose;sop;personal statement;grant;admission
calendar|Sort out your calendar|10|1|=|Quick|calendar;update calendar;add to calendar
`,
'Study': `
study|Study|45|6|~|Takes all your focus|study;revise;revision;learn;prepare for exam;exam prep;prep for test;syllabus
library|Study at the library|120|8|~|Two hours of staying on it|library
lecture|Go to a lecture|60|4|~|Sitting still and following along|lecture;class;attend class;seminar;tutorial;college
recorded|Watch a recorded lecture|60|5|~|Nobody's watching, so drifting off is easy|recorded lecture;watch lecture;lecture video;lecture recording;online class;zoom class;webinar
textbook|Read a textbook chapter|45|6|~|Slow reading that needs all your focus|read chapter;textbook;reading for class;course reading;chapter;module reading
paper|Read a research paper|45|6|~|Dense, and slow going|research paper;research article;journal article;read paper;read article;literature review
notes|Write up notes|40|5|~|Focus, and a lot of writing|note;make note;write note;rewrite note;type up note;summary;summarise
flashcards|Flashcards|20|3|~|Short bursts of effort|flashcard;anki;vocabulary;memorise
problems|Do a problem set|60|7|~|Hard thinking, and getting stuck|problem set;problem;practice question;question bank;sum;numerical;worksheet;solve
pastpaper|Do a past paper|120|9|~|An exam, with nobody making you|past paper;mock test;mock exam;sample paper;previous year;practice test;practice exam;mock;mock paper
essay|Write an essay|60|7|~|Starting from a blank page|essay
assignment|Work on an assignment|60|7|~|Thinking, writing and a deadline|assignment;homework;coursework;project work;college project;tutorial sheet
report|Write a report|60|7|~|Long writing that has to be right|report;lab report;write up
thesis|Work on your thesis|60|8|~|Big, and never quite finished|thesis;dissertation;research proposal;synopsis
research|Look into a topic|45|5|~|Easy to get lost in|research;find source;look up;look into;background reading
references|Fix the references|30|4|~|Tiny details, one after another|reference;citation;cite;footnote;bibliography;bluebook
slides|Make a presentation|60|6|~|Thinking and polishing|slide;presentation slide;ppt;powerpoint;deck;make presentation;prepare presentation;prepare slide
presenting|Give a presentation|20|7|=|Everyone looks at you|give presentation;present;presentation;speech;speak in class;public speaking;pitch
groupwork|Group project meeting|45|4|~|Keeping five people on one thing|group project;group work;group meeting;team project;group study;study group
exam|Sit an exam|180|10|=|As hard as a single task gets|exam;final exam;midterm;end sem;semester exam;test;entrance exam;clat
viva|Viva or oral exam|30|8|=|Questions, face to face|viva;oral exam;oral test
quiz|Take a quiz|20|4|=|Short, with some pressure|quiz;class test
lab|Lab session|120|6|~|On your feet, following steps|lab;practical;lab session;experiment
teach|Teach or tutor someone|60|5|~|Explaining takes more than knowing|teach;tutor;tuition;mentor;explain
language|Practise a language|20|3|~|Short, and it adds up|duolingo;language;learn spanish;learn french;learn german;learn japanese;learn korean;practise spanish;practise french;practise german;hindi;sanskrit
course|Do an online course|45|5|~|Only you are holding yourself to it|online course;course;udemy;coursera;lesson;tutorial video;certification
handin|Hand something in|10|3|=|The last step, and it gets forgotten|submit;hand in;turn in;upload assignment;submission
proofread|Proofread|30|4|~|Slow, careful reading|proofread;edit draft;edit essay;final check;review draft;proof
outline|Make an outline|20|4|=|Short, but real thinking|outline;structure;mind map;brainstorm;plan essay
startdraft|Open it and start|5|2|=|Five minutes, and the hardest part is over|open the draft;open draft;first line;first paragraph;just start;open the document
`,
'Law': `
mootday|A day of moot court|480|8|!|On your feet, being questioned and judged all day|moot court;moot;moot round;oral round;moot competition
mootprep|Prepare for moot court|90|8|~|Knowing it well enough to be questioned on it|moot prep;moot court prep;prepare moot;moot practice;practise moot;practise argument;oral argument;practise speech;prepare argument;mock trial;mock round;moot argument;moot speech
memorial|Draft a memorial|90|8|~|Heavy research and exact writing|memorial;written submission;draft memorial;moot memorial;moot court memorial;memo
casebrief|Read and brief a case|40|6|~|Long sentences and hard logic|case brief;brief case;read case;case law;judgment;judgement;case analysis
legalresearch|Legal research|60|6|~|Easy to get lost in|legal research;moot research;scc;manupatra;westlaw;lexis;find case
bareact|Read the bare act|40|5|~|Dry, and every word counts|bare act;statute;legislation;read section;constitution
draftlegal|Draft a contract or notice|60|7|~|Every word counts|draft contract;contract draft;legal notice;draft agreement;plaint;affidavit;draft petition;petition
courtvisit|Visit a court|180|6|~|A long day of watching closely|court visit;visit court;go to court;court hearing;attend court
client|See a client|45|5|=|Listening hard, and choosing your words|client;legal aid;client meeting;client call;client counselling
`,
'Work': `
workday|A day at work or an internship|480|10|=|The whole day, every day|work;internship;office;go to work;work day;day at work;intern
startwork|Start work|5|2|=|Sitting down is the hard part|start work;begin work;open laptop
shift|Work a shift|240|9|~|Hours on your feet or on duty|shift;part time;part time job
meeting|Meeting|30|3|~|Listening and sitting still|meeting;standup;catch up;team call;zoom;sync
bigmeeting|An important meeting|45|5|=|You have to be sharp|review meeting;performance review;one on one;board meeting;meet professor;meet supervisor;meet advisor;meet guide
deepwork|Focused work|60|6|~|Takes all your focus|deep work;focus;focused work;work on project;project
code|Write code|60|6|~|Holding a lot in your head at once|code;coding;program;programming;debug;bug;app;leetcode;github;deploy;feature
design|Design something|60|6|~|Many tries before it's right|design;figma;poster;logo;mockup
writing|Write something|45|6|~|Starting from a blank page|write;blog;article;draft;newsletter;script;copy
videoedit|Edit video or photos|60|5|~|Fiddly, and time disappears|edit video;video editing;edit photo;edit reel;edit clip
interview|Job interview|45|8|=|Being judged, live|interview;job interview;hr round;technical round
interviewprep|Prepare for an interview|45|6|~|Guessing what they'll ask|interview prep;prepare for interview;prepare interview;practise interview;mock interview
cv|Update your CV|45|5|~|Hard to write about yourself|cv;resume;portfolio;linkedin
jobapply|Apply for a job or internship|40|6|~|A lot of effort, and maybe silence|apply for job;job application;apply for internship;internship application;cover letter;apply;apply to
networking|Reach out to someone new|20|5|=|It's scary to go first|network;networking;reach out;cold email;connect with
finish|Finish something with a deadline|60|7|~|Pressure on top of the work|deadline;finish;complete;wrap up
workadmin|Work admin|30|3|~|Dull, but clear|timesheet;invoice;expense report;tracker;admin;data entry
recordvideo|Record a video or podcast|60|6|~|Talking to a camera is harder than it looks|record video;record podcast;podcast;youtube;voice over;shoot video
`,
'Moving': `
exercise|Exercise|30|5|~|Hard on the body|exercise;workout;work out;training;fitness
gym|Gym|60|7|~|An hour of hard work, plus getting there|gym;weight;lift weight;strength;leg day;chest day;push day;pull day;back day
run|Run|30|6|~|Hard from start to finish|run;running;jog;5k;10k;sprint
walk|Walk|20|2|~|Gentle, and good for your head|walk;stroll;step;evening walk
hike|Long walk or hike|90|5|~|Long, but at your own pace|hike;long walk;hiking
cycle|Cycle|40|5|~|Your legs do the work|cycle;cycling;bike ride;ride bike;spin
swim|Swim|40|6|~|Your whole body, plus the changing room|swim;swimming;pool;lap
yoga|Yoga or Pilates|30|4|~|Slow, but it asks a lot|yoga;pilates;surya namaskar;asana
sport|Play a sport|60|6|~|Hard work that feels like play|football;cricket;badminton;tennis;basketball;volleyball;table tennis;squash;match;sport;hockey;golf;net practice
dance|Dance|40|5|~|A real workout, with music|dance;zumba;dance class;choreography
climb|Climbing|60|6|~|Strength and nerve|climb;climbing;bouldering
martial|Martial arts or boxing|60|7|~|Hard, and you can't switch off|boxing;karate;judo;taekwondo;martial art;kickboxing;mma
pushups|A few push-ups|5|2|~|Short and sharp|push up;pushup;squat;plank;sit up;pull up;abs
hiit|Hard interval workout|20|6|~|Short, but as hard as it gets|hiit;interval;tabata;circuit;crossfit
rope|Skip rope|10|3|~|Short and breathless|skip rope;skipping;jump rope
stretch|Stretch|10|2|~|Gentle|stretch;mobility;foam roll
physio|Physio exercises|15|3|~|Boring, and they matter|physio;physiotherapy;rehab exercise
stairs|Take the stairs|5|1|=|A small win|stair
race|Run a race|120|10|=|Everything you've got|race;half marathon;marathon;race day;triathlon
trekday|A day of trekking|480|8|!|Your legs, all day|trek;trekking;summit
tournament|A day of matches|480|8|!|Hard on the body and the nerves|tournament;sports day;match day;competition;contest
`,
'Head and rest': `
meditate|Meditate|10|2|~|Short, but hard to stay with|meditate;meditation;breathing;breathe;mindfulness;headspace
still|Sit quietly|30|2|~|Asks nothing of the body, but it can take real focus|sit quietly;sit still;do nothing;silence;quiet time
journal|Write in your journal|10|2|=|A few honest lines|journal;diary;gratitude;journaling;morning pages
readbook|Read a book|30|3|~|Easy to enjoy, harder to start|read;book;novel;read page;reading;kindle
therapy|Therapy|50|6|=|Talking about the hard things|therapy;therapist;counselling;counselor;counsellor;psychologist;psychiatrist
pray|Pray|10|1|=|A quiet moment|pray;prayer;temple;church;mosque;namaz;puja;mandir;gurudwara
break|Take a real break|15|1|=|Rest counts too|break;coffee break;tea break;rest;relax;chill;pause
nap|Take a nap|20|1|=|Rest counts too|nap;power nap
sunlight|Get some sunlight|15|1|=|Good for your head|sunlight;fresh air;go outside;outside;sun
hobby|Time for a hobby|45|2|=|Just for you|hobby;lego;knit;crochet;puzzle;game;gaming;play game;chess
phonefree|Time without your phone|60|4|~|Harder than it sounds|no phone;without phone;phone free;screen free;digital detox;no social media;no instagram
sickrest|Rest when you're ill|120|3|=|Getting better is the job today|sick;rest and recover;recover;ill;sick day
watch|Watch something|45|1|=|Rest counts too|watch tv;tv;series;netflix;anime;watch youtube;episode;watch show;binge
music|Listen to music|20|1|=|A small lift|listen to music;music;listen podcast;listen to podcast;audiobook
`,
'Making things': `
draw|Draw or paint|45|4|~|Focus that feels good|draw;paint;sketch;sketchbook;drawing;painting;watercolour;doodle
instrument|Practise an instrument|30|4|~|Repeating the hard bits|piano;guitar;violin;drum;keyboard practice;tabla;flute;ukulele;practise music;music practice;instrument
sing|Sing|30|3|~|Good for you, a bit exposing|sing;singing;vocal;choir;riyaz
song|Write music|60|5|~|Many tries before one works|write song;write music;compose;make beat;produce;mix track;songwriting
photo|Take photos|45|3|~|Out and looking closely|photo;take photo;photography;photoshoot
craft|Make something by hand|60|4|~|Slow, and your hands are busy|craft;sew;sewing;pottery;diy;build;model;woodwork
film|Film something|90|6|~|A lot has to go right at once|film;shoot;short film;filming
story|Write a story|45|5|~|You make it all up yourself|story;fiction;poem;poetry;screenplay;novel writing
skill|Practise something new|30|4|~|Being bad at it for a while|practise;practice;learn to;rehearse;rehearsal
`,
'People': `
family|Time with family|60|2|=|Good, and it still takes something|family;family time;family dinner;visit parent;visit grandparent
callfamily|Call your family|20|2|=|Easy once they pick up|call mom;call mum;call dad;call grandma;call grandpa;call grandparent;call parent;call home;call sister;call brother;call family;call nani;call dadi
friends|See friends|120|3|=|Fun, and it takes energy too|friend;hang out;socialise;socialize;meet friend;coffee with;lunch with;dinner with;catch up with;meet up
callfriend|Call a friend|20|2|=|Easy once you've dialled|call friend;facetime;video call
party|Go to a party|180|5|=|Loud, late and full of people|party;birthday party;club;night out
date|Go on a date|120|5|=|Exciting, and nerve-racking|date;date night;anniversary
hardtalk|Have a hard talk|30|7|=|You'd rather do anything else|difficult conversation;hard conversation;hard talk;confront;talk to;talk about;break up
sorry|Say sorry|10|5|=|Short, and hard to start|apologise;say sorry;apologize;make up with
help|Help someone|45|4|~|Your time, on someone else's plan|help;favour;favor;help out
kids|Look after kids|120|7|~|No breaks, no switching off|babysit;kid;child;children;baby;look after
schoolrun|The school run|30|3|=|Everyone out of the door on time|school run;drop kid;pick up kid;school drop;school pickup;pick up kids;drop kids
care|Look after someone who's ill|60|6|~|Tiring in every way|take care of;hospital visit;visit hospital;look after mom;look after dad;caregiver
birthday|Wish someone a happy birthday|5|1|=|Tiny, and it means a lot|birthday;wish;happy birthday
thanks|Write a thank-you|10|2|=|Short and kind|thank;thank you;thank you note;write card;write letter
host|Have people over|180|7|=|Cleaning, cooking and being on|host;guest;have people over;people coming over;dinner party
event|Go to an event|150|5|=|Crowds, noise and getting there|event;concert;festival;function;talk by;show;exhibition;movie;theatre;cinema
volunteer|Volunteer|120|6|~|Hours for someone else|volunteer;ngo;social work;community service;nss
meetnew|Meet new people|90|6|=|A lot of small talk|society meeting;club meeting;meetup;committee;orientation;introduce;new people
weddingday|A wedding day|480|8|!|Hours of people, noise and good clothes|wedding;shaadi;sangeet;reception
`,
'Health': `
doctor|See a doctor|45|5|=|Travel, waiting and worry|doctor;clinic;check up;checkup;gp;dermatologist;physician
dentist|Dentist|45|6|=|Nobody looks forward to this|dentist;dental;teeth cleaning;root canal;orthodontist
tests|Get a medical test|30|5|=|Quick, but you don't look forward to it|blood test;medical test;x ray;mri;ultrasound;ecg;health check
hospital|Hospital appointment|120|7|=|Hours of waiting and worry|hospital;specialist;surgery follow up
eyes|Eye test|40|3|=|Easy, but you have to go|eye test;optician;glasses;contact lens;eye doctor
vaccine|Get a vaccine|30|3|=|A short sting|vaccine;vaccination;flu shot;injection
refill|Refill a prescription|15|2|=|Small, and easy to forget|prescription;refill
logmood|Note how you feel|3|1|=|A few seconds|mood;log mood;track mood;check in with myself;how i feel
`,
'Digital': `
inboxzero|Clear out your inbox|45|5|~|Hundreds of tiny decisions|inbox zero;clear inbox;clean inbox;sort email;organise email
files|Sort your files|30|4|~|Every file is a decision|file;organise file;folder;desktop;google drive;sort download
backup|Back up your things|20|2|=|Easy, and nobody does it|backup;back up;save file
phoneclean|Clear out your phone|20|2|~|Easy to get lost in old photos|clear phone;delete photo;phone storage;delete app;clean phone;sort photo;gallery
passwords|Sort your passwords|20|3|=|Dull, and it matters|password;two factor;security check
updates|Update your devices|10|1|=|Mostly waiting|update phone;update laptop;software update;update windows;update app
setup|Set something up|45|4|~|There's always one step that fails|set up;setup;install;configure;connect
postonline|Post something online|30|3|~|Choosing the words is the hard part|post on instagram;post on linkedin;social media post;caption;post reel;tweet;upload video
`,
'Getting around': `
commute|Commute|40|2|~|Noise and waiting|commute;metro;bus;train to;drive to;travel to college;travel to work;go home
packtrip|Pack for a trip|45|5|~|Trying to think of everything|pack for trip;pack;pack suitcase;packing;pack luggage
unpack|Unpack|20|3|=|Easy to leave for a week|unpack;unpacking;empty suitcase
plantrip|Plan a trip|60|5|~|Fun, but full of decisions|plan trip;itinerary;plan holiday;plan vacation;plan travel
booktravel|Book travel|30|4|=|Dates, prices and small print|book flight;book ticket;book hotel;book train;train ticket;flight ticket;irctc;book cab;book bus
drivelesson|Driving lesson|60|6|=|All your attention, the whole time|driving lesson;driving class;learn to drive;practise driving;driving practice
drivetest|Driving test|45|8|=|Being judged while you drive|driving test;driving exam;rto
lift|Take or fetch someone|60|3|~|Driving and waiting|airport;pick up from;drop at;drop to;railway station;give a lift
travelday|A travel day|480|8|!|Early start, queues and heavy bags|flight;travel day;fly to;fly home;journey;road trip;travel
`,
'Whole days': `
munday|A day of debate or MUN|480|8|!|Thinking fast, in front of everyone|mun;model un;debate;debating;model united nations
hackathon|A hackathon day|600|8|!|Building under pressure, all day|hackathon;datathon;game jam
conference|A conference day|480|8|!|Hours of listening, and people everywhere|conference;summit day;symposium;convention;workshop
runevent|Run an event|480|8|!|Everything goes through you|organise event;organize event;run event;fest;college fest;coordinate event;host event;manage event
examday|A day with several exams|420|8|!|One exam after another|two exam;exams all day;exam day
`,
};
