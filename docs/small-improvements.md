# Small improvements and fixes

These should all be straightforward. Move them to ## Done at the bottom if they are done.

- when you click 'nieuw maken' and you are in the modal for a new presentation, clicking outside of the modal should not instantly close it. The text 'Kies een titel en taal. Daarna ga je direct naar de editor in die taal.' should have some room below it. Not sure if it should have margin-tbottom or the Title input field should have a margin-top, but our UI should have rules in place that don't make them so close togehter. Figure out how to improve this and do it. Also, the title input field should not be so wide. And the language switch should have a label above it.
- Move the 'AI toevoegen...' button to the 'slide invoegen' modal. Make it stand out there. It doesn't need to be a dedicated button in the slides list.
- when you open the follow-along view in the alternative language you will see 'Translating… (refresh to check if done)'. you shouldn't have to manually refresh, it should auto-refresh when done.
- the follow along view shows the first slide even when the presentation is not active. It should show 'presentation is not active' but it could show this on top of a muted version of the first slide or something.
- make the slides list collapse (to a go out of the way or just show numbers) and expand like a side drawer to have more screen real estate in edit mode.
- better keyboard control. When using up/down arrows to select slides in the slide list, you should also be able to select the + button in betweek slides, and hit enter to activate it (instead of having to point and click it)
- when you are cycling through slides and get to the last one, hitting the right arrow key should not have the effect of re-loading the slide. It should instead just show a subtle message indicating you have reached the end of the presentation.
- The 'uitloggen' button should be further down if there is room and be a little bit muted to not be so inviting. It should be there if you need it but that will be rare. The button should have a certain class that gives it that look.
- the dropdown for the 'Achtergrond' selector for a background color does not look like a dropdown. It should not be as white as an input field and probably also have a downward facing arrow on the right side - use conventions for dropdown selector UI design to make things like this better.
- When picking a background image on the title slide, the three image buttons are a little verbose, and don't fit on 1 line. Make it 'Kies' instead of 'Kies uit beelbank...' and 'Upload' instead of 'Upload eigen afbeelding'.
- when picking a new slide, 'Standaard' should be renamed as 'Thema-specifiek'. 'Titel' should be listed first. Create a category called 'Media' and list imag + tekst, afbeelding, Videodia and Partner split there. Kern is Titel, Sectie, Inhoud, Citaat.
- In the 'slide invoegen' modal, it says 'Invoegen tussen slide 1 en 2' or some other position. Allow the user to override it there by inserting it after slide number X. If the number is higher than there are slides, add it at the end. Also add a button to let the user choose to directly add it at the end.
- The Q&A functionality should be optional. There should be a settings menu for a presentation that shows settings in a modal.
- the 'img + tekst' slide shows the Dutch and English alt text input fields on both language versions. It should only show the input field for the Dutch alt text on the Dutch slide and the English alt text input field on the English version of the slide.

## Done
